package com.campusconnect.controller;

import java.util.Map;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import com.campusconnect.service.PlacementService;

@RestController
@RequestMapping("/api/public")
public class PublicController {

    private final PlacementService placementService;

    public PublicController(PlacementService placementService) {
        this.placementService = placementService;
    }

    @GetMapping("/summary")
    public ResponseEntity<Map<String, Object>> getPublicSummary() {
        return ResponseEntity.ok(placementService.getPublicSummary());
    }
}
