package com.triecg.holter.ecgservice.exception;

import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;

import java.util.Map;

@ControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(Throwable.class)
    public ResponseEntity<?> handleAllExceptions(Throwable ex) {
        ex.printStackTrace();
        return ResponseEntity.status(500).body(Map.of("error", "GLOBAL HANDLER: " + ex.toString()));
    }
}
