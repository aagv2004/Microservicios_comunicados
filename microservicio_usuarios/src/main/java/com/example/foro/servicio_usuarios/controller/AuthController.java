package com.example.foro.servicio_usuarios.controller;

import java.net.URI;

import jakarta.validation.Valid;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import com.example.foro.servicio_usuarios.dto.*;
import com.example.foro.servicio_usuarios.service.AuthService;
import com.example.foro.servicio_usuarios.service.UsuarioService;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final UsuarioService usuarios;
    private final AuthService authService;
    private final com.example.foro.servicio_usuarios.security.Sesiones sesiones;

    public AuthController(UsuarioService usuarios, AuthService authService,
            com.example.foro.servicio_usuarios.security.Sesiones sesiones) {
        this.sesiones = sesiones;
        this.usuarios = usuarios;
        this.authService = authService;
    }

    @PostMapping("/registro")
    public ResponseEntity<UsuarioResponse> registrar(@Valid @RequestBody RegistroRequest datos) {
        var usuario = usuarios.registrar(datos);
        return ResponseEntity.created(URI.create("/api/usuarios/" + usuario.id())).header("X-Session-Token", sesiones.crear(usuario.id())).body(usuario);
    }

    @PostMapping("/login")
    public ResponseEntity<LoginResponse> login(@Valid @RequestBody LoginRequest datos) {
        var login = authService.login(datos);
        return ResponseEntity.ok().header("X-Session-Token", sesiones.crear(login.usuario().id())).body(login);
    }

    @PostMapping("/codigo-recuperacion")
    public java.util.Map<String, String> codigo(Authentication auth) {
        return java.util.Map.of("codigo", usuarios.generarCodigo(auth));
    }

    @PostMapping("/restablecer")
    public ResponseEntity<Void> restablecer(@Valid @RequestBody RestablecerRequest datos) {
        usuarios.restablecer(datos);
        return ResponseEntity.noContent().build();
    }

    @PostMapping("/logout")
    public ResponseEntity<Void> logout(@RequestHeader(value = "Authorization", required = false) String authorization) {
        sesiones.revocar(authorization);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/me")
    public UsuarioResponse actual(Authentication auth) {
        return usuarios.buscar(Long.valueOf(auth.getName()), auth);
    }
}
