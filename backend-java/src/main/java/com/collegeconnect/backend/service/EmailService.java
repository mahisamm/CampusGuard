package com.collegeconnect.backend.service;

import com.collegeconnect.backend.config.AppProperties;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

/**
 * Outbound email with a working default.
 *
 * <p>In {@code console} mode messages are logged rather than sent, so the whole
 * verification flow is exercisable with no SMTP account; the API additionally hands
 * the code back to the caller in that mode (and only that mode) so the sign-up form
 * can display it. Setting {@code MAIL_MODE=smtp} plus {@code SMTP_*} switches to real
 * delivery with no code change.
 */
@Service
public class EmailService {

    private static final Logger log = LoggerFactory.getLogger(EmailService.class);

    private final AppProperties props;
    private final JavaMailSender mailSender;

    public EmailService(AppProperties props, JavaMailSender mailSender) {
        this.props = props;
        this.mailSender = mailSender;
    }

    /** True when codes may safely be echoed back through the API for local testing. */
    public boolean isConsoleMode() {
        return !props.getMail().isSmtp();
    }

    public void sendVerificationCode(String to, String name, String code, long ttlMinutes) {
        send(to,
                "Your CampusGuard verification code",
                """
                Hi %s,

                Your CampusGuard verification code is:

                    %s

                It expires in %d minutes. If you did not request this, you can ignore
                this email — nobody can act on the code without it.

                — CampusGuard
                """.formatted(name == null ? "there" : name, code, ttlMinutes));
    }

    public void sendClaimNotification(String to, String name, String subject, String body) {
        send(to, subject, """
                Hi %s,

                %s

                Open CampusGuard to continue.

                — CampusGuard
                """.formatted(name == null ? "there" : name, body));
    }

    /**
     * Never lets a mail failure break the request that triggered it. A student whose
     * claim was accepted should not see an error because the SMTP host blinked.
     */
    @Async
    public void send(String to, String subject, String body) {
        if (isConsoleMode()) {
            log.info("""

                    ┌─ EMAIL (console mode — not sent) ─────────────────────────────
                    │ To:      {}
                    │ Subject: {}
                    ├───────────────────────────────────────────────────────────────
                    {}
                    └───────────────────────────────────────────────────────────────""",
                    to, subject, body.stripTrailing());
            return;
        }
        try {
            SimpleMailMessage message = new SimpleMailMessage();
            message.setFrom(props.getMail().getFrom());
            message.setTo(to);
            message.setSubject(subject);
            message.setText(body);
            mailSender.send(message);
            log.debug("Sent email to {} subject={}", to, subject);
        } catch (Exception ex) {
            log.error("Email delivery failed to={} subject={}", to, subject, ex);
        }
    }
}
