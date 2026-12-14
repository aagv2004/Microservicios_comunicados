package com.example.foro.servicio_usuarios.security;

import java.io.IOException;
import java.time.Instant;
import java.util.UUID;
import java.util.List;
import java.util.concurrent.ConcurrentHashMap;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import com.example.foro.servicio_usuarios.repository.UsuarioRepository;

@Component
public class Sesiones {
    private record Sesion(Long usuarioId, String hash, Instant vence) {}

    private final ConcurrentHashMap<String, Sesion> activas = new ConcurrentHashMap<>();
    private final UsuarioRepository usuarios;

    public Sesiones(UsuarioRepository usuarios) {
        this.usuarios = usuarios;
    }

    public String crear(Long id) {
        var ahora = Instant.now();
        activas.values().removeIf(sesion -> !sesion.vence().isAfter(ahora));
        var usuario = usuarios.findById(id).orElseThrow();
        var token = UUID.randomUUID().toString();
        activas.put(token, new Sesion(id, usuario.getPasswordHash(), ahora.plusSeconds(28800)));
        return token;
    }

    public void revocar(String authorization) {
        if (authorization != null && authorization.startsWith("Bearer ")) {
            activas.remove(authorization.substring(7));
        }
    }

    public OncePerRequestFilter filtro() {
        return new OncePerRequestFilter() {
            @Override
            protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                    FilterChain chain) throws ServletException, IOException {
                var header = request.getHeader("Authorization");
                if (header != null && header.startsWith("Bearer ")) {
                    var sesion = activas.get(header.substring(7));
                    if (sesion != null && sesion.vence().isAfter(Instant.now())) {
                        usuarios.findById(sesion.usuarioId())
                                .filter(usuario -> sesion.hash().equals(usuario.getPasswordHash()))
                                .ifPresent(usuario -> {
                                    var context = SecurityContextHolder.createEmptyContext();
                                    context.setAuthentication(UsernamePasswordAuthenticationToken.authenticated(
                                            usuario.getId().toString(), null,
                                            List.of(new SimpleGrantedAuthority("ROLE_" + usuario.getRol().name()))));
                                    SecurityContextHolder.setContext(context);
                                });
                    }
                }
                chain.doFilter(request, response);
            }
        };
    }
}
