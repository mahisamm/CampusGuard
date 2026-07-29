package com.collegeconnect.backend.controller;

import com.collegeconnect.backend.dto.ApiDtos.MessageResponse;
import com.collegeconnect.backend.dto.ApiDtos.PageResponse;
import com.collegeconnect.backend.dto.ItemDtos.*;
import com.collegeconnect.backend.dto.PlatformDtos.MatchResponse;
import com.collegeconnect.backend.exception.ApiException;
import com.collegeconnect.backend.model.Attachment;
import com.collegeconnect.backend.security.CurrentUser;
import com.collegeconnect.backend.service.ItemService;
import com.collegeconnect.backend.service.MatchService;
import com.collegeconnect.backend.service.StorageService;
import jakarta.validation.Valid;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.time.Duration;
import java.util.List;

@RestController
@RequestMapping("/api")
public class ItemController {

    private final ItemService itemService;
    private final StorageService storageService;
    private final MatchService matchService;

    public ItemController(ItemService itemService,
                          StorageService storageService,
                          MatchService matchService) {
        this.itemService = itemService;
        this.storageService = storageService;
        this.matchService = matchService;
    }

    @GetMapping("/items")
    public PageResponse<ItemResponse> feed(
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String category,
            @RequestParam(required = false) Long zoneId,
            @RequestParam(required = false, name = "q") String query,
            @RequestParam(defaultValue = "false") boolean includeResolved,
            @RequestParam(defaultValue = "1") int page,
            @RequestParam(defaultValue = "12") int limit) {
        return itemService.feed(CurrentUser.require(), type, category, zoneId, query,
                includeResolved, page, limit);
    }

    @GetMapping("/items/{id}")
    public ItemResponse get(@PathVariable Long id) {
        return itemService.get(id, CurrentUser.require());
    }

    @GetMapping("/items/{id}/matches")
    public List<MatchResponse> matchesForItem(@PathVariable Long id) {
        var user = CurrentUser.require();
        // Proves the item is visible to this campus before exposing its pairings.
        itemService.get(id, user);
        return matchService.forItem(id, user.getId());
    }

    @PostMapping("/items")
    @ResponseStatus(HttpStatus.CREATED)
    public ItemResponse create(@Valid @RequestBody CreateItemRequest request) {
        return itemService.create(request, CurrentUser.require());
    }

    @DeleteMapping("/items/{id}")
    public MessageResponse delete(@PathVariable Long id) {
        itemService.delete(id, CurrentUser.require());
        return new MessageResponse("Report removed.");
    }

    @GetMapping("/zones")
    public List<ZoneResponse> zones() {
        return itemService.zones(CurrentUser.require());
    }

    /**
     * Image upload.
     *
     * <p>Multipart rather than base64-in-JSON: a 5 MB photo becomes 6.7 MB of JSON
     * once encoded, and the previous flow held the whole thing in memory as a string
     * before writing it to a column that could not hold it.
     */
    @PostMapping(value = "/attachments", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    @ResponseStatus(HttpStatus.CREATED)
    public UploadResponse upload(@RequestParam("file") MultipartFile file) {
        return storageService.store(file, CurrentUser.require());
    }

    /**
     * Serves image bytes.
     *
     * <p>Content is immutable once stored, so it carries a long max-age and a strong
     * ETag; browsers then re-fetch a feed of thirty photos exactly zero times.
     */
    @GetMapping("/attachments/{id}")
    public ResponseEntity<byte[]> attachment(@PathVariable Long id,
                                             @RequestHeader(value = "If-None-Match", required = false) String ifNoneMatch) {
        var user = CurrentUser.require();
        Attachment attachment = storageService.find(id, user.getOrganization().getId())
                .orElseThrow(() -> ApiException.notFound("Image"));

        String etag = "\"" + attachment.getSha256() + "\"";
        if (etag.equals(ifNoneMatch)) {
            return ResponseEntity.status(HttpStatus.NOT_MODIFIED).eTag(etag).build();
        }

        return ResponseEntity.ok()
                .eTag(etag)
                .cacheControl(CacheControl.maxAge(Duration.ofDays(365)).cachePrivate().immutable())
                .contentType(MediaType.parseMediaType(attachment.getContentType()))
                .contentLength(attachment.getSizeBytes())
                .body(attachment.getData());
    }
}
