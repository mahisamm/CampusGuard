package com.collegeconnect.backend.model;

public enum ItemType {
    /** Someone is missing this and wants it back. */
    LOST,
    /** Someone is holding this and wants to return it. */
    FOUND;

    /** The type a match candidate must have to pair with this one. */
    public ItemType counterpart() {
        return this == LOST ? FOUND : LOST;
    }
}
