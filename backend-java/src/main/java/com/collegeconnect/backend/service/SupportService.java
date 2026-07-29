package com.collegeconnect.backend.service;

import com.collegeconnect.backend.dto.PlatformDtos.SupportAction;
import com.collegeconnect.backend.dto.PlatformDtos.SupportResponse;
import com.collegeconnect.backend.model.User;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.Locale;
import java.util.Set;

/**
 * The support assistant.
 *
 * <p>This replaces a controller that returned the literal string "This is a mock
 * response … integrate the OpenAI API in ChatController.java" to every user who
 * asked for help.
 *
 * <p>It is deliberately a deterministic intent matcher rather than a language model:
 * it needs no API key, cannot invent a policy that does not exist, and every answer
 * ends in a link to the screen that actually resolves the question. The dispute path
 * — the one the original brief specifically asked for — is handled first, because a
 * user typing "someone else claimed my laptop" needs a route to a human, not a
 * chat reply.
 *
 * <p>{@code LLM UPGRADE}: implement this interface against a model and keep the
 * action links; the value here is the routing, not the prose.
 */
@Service
public class SupportService {

    private record Intent(Set<String> triggers, String reply, List<SupportAction> actions) {
    }

    private static final List<Intent> INTENTS = List.of(

            new Intent(
                    Set.of("dispute", "false", "falsely", "someone else", "stole", "fraud", "lying",
                            "not theirs", "wrongly", "scam", "impersonat"),
                    """
                    If you believe someone is falsely claiming an item, do not hand it over.

                    Open the claim and choose "Refer to administrators". That freezes the claim \
                    immediately — no handover code can be issued while it is under review — and \
                    sends both sides' descriptions, the full message history and a timestamped \
                    record of every action to your campus administrators, who will decide.

                    If you are already holding the item, keep it, or hand it to the lost-and-found \
                    desk rather than to the person claiming it.""",
                    List.of(new SupportAction("Go to my claims", "/activity"),
                            new SupportAction("Contact the desk", "/support"))),

            new Intent(
                    Set.of("code", "otp", "6-digit", "six digit", "handover code", "pin"),
                    """
                    The handover code proves the two of you actually met.

                    Whoever the item belongs to receives the code; whoever is holding it types the \
                    code in. So if you found something and are handing it over, ask the owner to \
                    read you their code. If you are collecting your own item, show your code to \
                    the person holding it.

                    Codes last 15 minutes and can be re-issued from the claim page if yours \
                    expires. After five wrong attempts the claim is automatically referred to \
                    administrators.""",
                    List.of(new SupportAction("Open my claims", "/activity"))),

            new Intent(
                    Set.of("claim", "how do i claim", "mine", "collect", "get it back"),
                    """
                    Open the item and choose "This is mine".

                    Describe something only the owner would know — what is inside, a scratch, a \
                    lock screen, a sticker. The person who reported it reads that description and \
                    decides. Vague claims get declined, so be specific.

                    Once accepted you can message each other to arrange a time and place, then \
                    complete the handover with the 6-digit code.""",
                    List.of(new SupportAction("Browse items", "/feed"))),

            new Intent(
                    Set.of("report", "found something", "lost something", "post", "upload", "submit"),
                    """
                    Use "Report an item" and say whether you lost it or found it.

                    A photo and a campus location matter more than anything else — they are what \
                    the matching engine uses to pair your report with its counterpart, usually \
                    within seconds of the other side being filed.

                    If you found something valuable, consider handing it to the lost-and-found \
                    desk and logging where you left it.""",
                    List.of(new SupportAction("Report an item", "/report"))),

            new Intent(
                    Set.of("match", "suggestion", "similar", "found a match", "recommend"),
                    """
                    CampusGuard scores every lost report against every open found report on \
                    category, description keywords, campus location and timing.

                    Anything convincing appears under Matches and both people are notified \
                    straight away. You do not need to keep refreshing the feed.""",
                    List.of(new SupportAction("See my matches", "/matches"))),

            new Intent(
                    Set.of("trust", "points", "score", "leaderboard", "rank", "reputation"),
                    """
                    Trust points reward the behaviour that makes this work: handing things in and \
                    seeing handovers through.

                    Reporting a found item earns 5, completing a handover earns 10, and returning \
                    an item to its owner earns 25. Departments are ranked on the leaderboard.""",
                    List.of(new SupportAction("View leaderboard", "/leaderboard"))),

            new Intent(
                    Set.of("password", "sign in", "login", "log in", "cannot access", "locked out",
                            "verification", "two step", "2fa", "mfa"),
                    """
                    Sign-in uses your college email address and password. You can turn on two-step \
                    verification in Settings, which emails a 6-digit code at each sign-in.

                    If you cannot get in at all, your campus administrator can reset the account — \
                    the lost-and-found desk will have their contact details.""",
                    List.of(new SupportAction("Settings", "/settings"))),

            new Intent(
                    Set.of("desk", "office", "where do i", "hand it in", "drop off", "physical"),
                    """
                    Valuable items are best handed to the lost-and-found desk rather than kept.

                    Log the item here first so its owner can find it, then take it to the desk and \
                    mention the tag code shown on your report.""",
                    List.of(new SupportAction("Report an item", "/report"))),

            new Intent(
                    Set.of("delete", "remove", "cancel", "withdraw", "took it down", "found it myself"),
                    """
                    If you got your item back outside CampusGuard, open it from My Activity and \
                    remove the report so nobody wastes time looking.

                    To withdraw a claim you made, open it and choose "Withdraw claim" — the item \
                    goes back into the pool for someone else.""",
                    List.of(new SupportAction("My activity", "/activity"))),

            new Intent(
                    Set.of("privacy", "email", "contact", "personal", "data", "who can see"),
                    """
                    Your email address is not shown on the public feed. It is revealed only to the \
                    other party once a claim has been accepted, and to campus administrators.

                    Every action on a claim is recorded with a timestamp so disputes can be \
                    settled from evidence rather than from memory.""",
                    List.of())
    );

    private static final String FALLBACK = """
            I can help with reporting an item, claiming something that is yours, handover codes, \
            matches, trust points, and what to do if a claim looks fraudulent.

            Try asking, for example, "how does the handover code work" or "someone is falsely \
            claiming my item". For anything else, your campus lost-and-found desk can help \
            directly.""";

    public SupportResponse answer(String question, User user) {
        String normalised = question.toLowerCase(Locale.ROOT);

        Intent best = null;
        int bestHits = 0;
        for (Intent intent : INTENTS) {
            int hits = (int) intent.triggers().stream().filter(normalised::contains).count();
            if (hits > bestHits) {
                bestHits = hits;
                best = intent;
            }
        }

        if (best == null) {
            List<SupportAction> actions = new java.util.ArrayList<>(List.of(
                    new SupportAction("Report an item", "/report"),
                    new SupportAction("Browse items", "/feed")));
            String desk = user.getOrganization() == null ? null : user.getOrganization().getDeskLocation();
            String reply = desk == null || desk.isBlank()
                    ? FALLBACK
                    : FALLBACK + "\n\nYour campus desk: " + desk;
            return new SupportResponse(reply, actions);
        }

        return new SupportResponse(best.reply(), best.actions());
    }
}
