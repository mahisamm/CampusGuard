package com.collegeconnect.backend.service;

import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.HexFormat;

/**
 * One-time codes and their hashes.
 *
 * <p>Uses {@link SecureRandom}, not {@code java.util.Random} — the latter is a linear
 * congruential generator whose entire future output is derivable from a couple of
 * observed values, which for a handover code means an attacker who sees one code can
 * predict the next.
 *
 * <p>Only the hash is ever stored. Codes are compared in constant time so that
 * response timing cannot be used to recover them digit by digit.
 */
@Component
public class CodeGenerator {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final HexFormat HEX = HexFormat.of();

    /** Zero-padded decimal code of the requested length. */
    public String numericCode(int length) {
        int bound = (int) Math.pow(10, length);
        return String.format("%0" + length + "d", RANDOM.nextInt(bound));
    }

    /** Short, unambiguous physical tag: no O/0/I/1 to survive being read off a label. */
    public String tagCode() {
        final String alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
        StringBuilder sb = new StringBuilder(6);
        for (int i = 0; i < 6; i++) {
            sb.append(alphabet.charAt(RANDOM.nextInt(alphabet.length())));
        }
        return sb.toString();
    }

    public String hash(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HEX.formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException ex) {
            throw new IllegalStateException("SHA-256 is required but unavailable", ex);
        }
    }

    /** Constant-time comparison; short-circuiting here would leak the code by timing. */
    public boolean matches(String plaintext, String expectedHash) {
        if (plaintext == null || expectedHash == null) return false;
        return MessageDigest.isEqual(
                hash(plaintext).getBytes(StandardCharsets.UTF_8),
                expectedHash.getBytes(StandardCharsets.UTF_8));
    }
}
