package com.example.foro.servicio_moderacion.security;

/** Verifica las credenciales y obtiene la identidad desde el servicio de Usuarios. */
public interface VerificadorIdentidad {
    Identidad verificar(String correo, String password);

    default Identidad verificarSesion(String authorization) {
        throw new org.springframework.security.authentication.BadCredentialsException("Sesion invalida");
    }
}
