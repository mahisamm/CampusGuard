package com.collegeconnect.backend.config;

import com.collegeconnect.backend.model.User;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.server.ServerHttpRequest;
import org.springframework.messaging.simp.config.MessageBrokerRegistry;
import org.springframework.web.socket.WebSocketHandler;
import org.springframework.web.socket.config.annotation.EnableWebSocketMessageBroker;
import org.springframework.web.socket.config.annotation.StompEndpointRegistry;
import org.springframework.web.socket.config.annotation.WebSocketMessageBrokerConfigurer;
import org.springframework.web.socket.server.support.DefaultHandshakeHandler;

import java.security.Principal;
import java.util.Map;

/**
 * STOMP over WebSocket — the transport for live notifications and handover chat.
 *
 * <p>Replaces the previous three-second polling loop: a chat message now arrives in
 * milliseconds instead of averaging 1.5 s of delay, and the server stops fielding
 * twenty requests per user per minute for a conversation that is usually idle.
 *
 * <p>Destinations:
 * <ul>
 *   <li>{@code /user/queue/notifications} — private, one subscriber (the recipient)</li>
 *   <li>{@code /topic/claim.{id}}         — the two parties to a claim</li>
 * </ul>
 */
@Configuration
@EnableWebSocketMessageBroker
public class WebSocketConfig implements WebSocketMessageBrokerConfigurer {

    @Override
    public void configureMessageBroker(MessageBrokerRegistry registry) {
        // In-memory broker: right for a single instance. A multi-instance
        // deployment relays through RabbitMQ/ActiveMQ by swapping this line.
        registry.enableSimpleBroker("/topic", "/queue");
        registry.setApplicationDestinationPrefixes("/app");
        registry.setUserDestinationPrefix("/user");
    }

    @Override
    public void registerStompEndpoints(StompEndpointRegistry registry) {
        // Native WebSocket — what the browser client actually uses.
        registry.addEndpoint("/ws")
                .setHandshakeHandler(new UserIdHandshakeHandler())
                // Same-origin deployment, so no cross-origin handshake is allowed.
                .setAllowedOriginPatterns("");

        // SockJS fallback on the same path, for networks that block WebSocket
        // upgrades outright — common on locked-down campus wifi.
        registry.addEndpoint("/ws")
                .setHandshakeHandler(new UserIdHandshakeHandler())
                .setAllowedOriginPatterns("")
                .withSockJS();
    }

    /**
     * Names the STOMP session after the numeric user id.
     *
     * <p>The authenticated principal is the {@code User} entity, whose
     * {@code toString()} would otherwise become the destination name — unstable and
     * leaky. Publishing to {@code /user/{id}/queue/...} needs a short, stable key.
     */
    private static class UserIdHandshakeHandler extends DefaultHandshakeHandler {

        @Override
        protected Principal determineUser(ServerHttpRequest request,
                                          WebSocketHandler wsHandler,
                                          Map<String, Object> attributes) {
            Principal principal = request.getPrincipal();
            if (principal instanceof org.springframework.security.core.Authentication auth
                    && auth.getPrincipal() instanceof User user) {
                String name = String.valueOf(user.getId());
                return () -> name;
            }
            return null;
        }
    }
}
