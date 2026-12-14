package com.example.foro.servicio_usuarios.dto;

import jakarta.validation.constraints.*;

public record RestablecerRequest(@NotBlank @Email @Size(max = 150) String correo,
        @NotBlank @Size(max = 64) String codigo, @NotBlank @Size(min = 10, max = 64) String passwordNueva) {
    @Override
    public String toString() { return "RestablecerRequest[datos protegidos]"; }
}
