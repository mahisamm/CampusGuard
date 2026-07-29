package com.collegeconnect.backend.dto;

import org.springframework.data.domain.Page;

import java.util.List;
import java.util.function.Function;

/** Shared response envelopes. */
public final class ApiDtos {

    private ApiDtos() {
    }

    public record MessageResponse(String message) {
    }

    /**
     * Paged payload.
     *
     * <p>Carries {@code totalPages} and {@code hasMore} so the client never has to
     * recompute paging arithmetic and get the edge cases wrong.
     */
    public record PageResponse<T>(
            List<T> items,
            long total,
            int page,
            int limit,
            int totalPages,
            boolean hasMore) {

        public static <E, T> PageResponse<T> from(Page<E> page, Function<E, T> mapper) {
            return new PageResponse<>(
                    page.getContent().stream().map(mapper).toList(),
                    page.getTotalElements(),
                    page.getNumber() + 1,
                    page.getSize(),
                    page.getTotalPages(),
                    page.hasNext());
        }
    }
}
