package com.collegeconnect.backend.controller;

import com.collegeconnect.backend.dto.ItemDtos.DeskLogRequest;
import com.collegeconnect.backend.dto.ItemDtos.ItemResponse;
import com.collegeconnect.backend.security.CurrentUser;
import com.collegeconnect.backend.service.ItemService;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.List;

/**
 * The physical lost-and-found desk.
 *
 * <p>Most items reach a university's lost-and-found by being handed to a person at a
 * counter, not by a student filling in a web form. Without a route for that, the
 * shelf full of umbrellas stays invisible to the system and the software describes
 * only a fraction of reality.
 *
 * <p>Staff log the item on the finder's behalf and get a short tag code to write on
 * the label, which is what ties the database row to the object on the shelf.
 */
@RestController
@RequestMapping("/api/desk")
@PreAuthorize("hasAnyRole('STAFF','ADMIN')")
public class DeskController {

    private final ItemService itemService;

    public DeskController(ItemService itemService) {
        this.itemService = itemService;
    }

    @PostMapping("/items")
    @ResponseStatus(HttpStatus.CREATED)
    public ItemResponse logWalkIn(@Valid @RequestBody DeskLogRequest request) {
        return itemService.logAtDesk(request, CurrentUser.require());
    }

    /** Everything this staff member has taken in, newest first. */
    @GetMapping("/items")
    public List<ItemResponse> myIntake() {
        return itemService.myReports(CurrentUser.require());
    }
}
