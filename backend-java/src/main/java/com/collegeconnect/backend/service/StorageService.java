package com.collegeconnect.backend.service;

import com.collegeconnect.backend.config.AppProperties;
import com.collegeconnect.backend.dto.ItemDtos.UploadResponse;
import com.collegeconnect.backend.exception.ApiException;
import com.collegeconnect.backend.model.Attachment;
import com.collegeconnect.backend.model.User;
import com.collegeconnect.backend.repository.AttachmentRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.util.List;
import java.util.Optional;

/**
 * Item photographs.
 *
 * <p>The previous implementation echoed the client's base64 straight back as a
 * {@code data:} URI and stored that string on the item row — which overflows a
 * {@code varchar(255)} on PostgreSQL, and puts megabytes of image into every feed
 * response. Bytes now live in their own table and are served by reference.
 *
 * <p>Content type is determined from the file's own magic bytes rather than the
 * client-declared MIME type, so renaming {@code payload.html} to {@code cat.png}
 * does not get it served back as HTML from our origin.
 */
@Service
public class StorageService {

    private final AttachmentRepository attachmentRepository;
    private final AppProperties props;

    public StorageService(AttachmentRepository attachmentRepository, AppProperties props) {
        this.attachmentRepository = attachmentRepository;
        this.props = props;
    }

    @Transactional
    public UploadResponse store(MultipartFile file, User uploader) {
        if (file == null || file.isEmpty()) {
            throw ApiException.badRequest("Choose an image to upload.");
        }

        int maxBytes = props.getUpload().getMaxBytes();
        if (file.getSize() > maxBytes) {
            throw new ApiException(org.springframework.http.HttpStatus.PAYLOAD_TOO_LARGE,
                    "That image is %.1f MB. The limit is %d MB."
                            .formatted(file.getSize() / 1048576.0, maxBytes / 1048576));
        }

        byte[] bytes;
        try {
            bytes = file.getBytes();
        } catch (IOException ex) {
            throw ApiException.badRequest("That upload could not be read. Please try again.");
        }

        String detected = sniffContentType(bytes);
        List<String> allowed = props.getUpload().contentTypeList();
        if (detected == null || !allowed.contains(detected)) {
            throw ApiException.badRequest("Images must be JPEG, PNG or WebP.");
        }

        var codeGenerator = new CodeGenerator();
        String sha = codeGenerator.hash(new String(bytes, java.nio.charset.StandardCharsets.ISO_8859_1));
        Long orgId = uploader.getOrganization().getId();

        // Two people photographing the same noticeboard poster should not cost twice.
        Attachment attachment = attachmentRepository
                .findFirstByOrganizationIdAndSha256(orgId, sha)
                .orElseGet(() -> {
                    Attachment fresh = new Attachment();
                    fresh.setOrganization(uploader.getOrganization());
                    fresh.setContentType(detected);
                    fresh.setSizeBytes(bytes.length);
                    fresh.setSha256(sha);
                    fresh.setData(bytes);
                    fresh.setUploadedBy(uploader);
                    return attachmentRepository.save(fresh);
                });

        return new UploadResponse(
                attachment.getId(),
                "/api/attachments/" + attachment.getId(),
                attachment.getSizeBytes(),
                attachment.getContentType());
    }

    @Transactional(readOnly = true)
    public Optional<Attachment> find(Long id, Long organizationId) {
        return attachmentRepository.findByIdAndOrganizationId(id, organizationId);
    }

    /**
     * Identifies the format from its signature.
     *
     * <p>JPEG {@code FF D8 FF}; PNG {@code 89 50 4E 47 0D 0A 1A 0A};
     * WebP {@code RIFF....WEBP}.
     */
    private String sniffContentType(byte[] b) {
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return "image/jpeg";
        }
        if (b.length >= 8
                && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G'
                && (b[4] & 0xFF) == 0x0D && (b[5] & 0xFF) == 0x0A
                && (b[6] & 0xFF) == 0x1A && (b[7] & 0xFF) == 0x0A) {
            return "image/png";
        }
        if (b.length >= 12
                && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return "image/webp";
        }
        return null;
    }
}
