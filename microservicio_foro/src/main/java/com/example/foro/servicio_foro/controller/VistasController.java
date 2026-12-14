package com.example.foro.servicio_foro.controller;

import java.util.List;
import java.util.stream.Collectors;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.bind.annotation.*;
import com.example.foro.servicio_foro.dto.TemaResponse;
import com.example.foro.servicio_foro.model.Tema;
import com.example.foro.servicio_foro.repository.*;
import com.example.foro.servicio_foro.security.Identidad;

@RestController
@RequestMapping("/api/vistas")
@Transactional(readOnly = true)
public class VistasController {
    private final TemaRepository temas;
    private final ComentarioRepository comentarios;

    public VistasController(TemaRepository temas, ComentarioRepository comentarios) {
        this.temas = temas;
        this.comentarios = comentarios;
    }

    public record Resumen(TemaResponse tema, long respuestas, boolean bloqueado, String motivo) {}
    public record Elemento(String tipo, Long id, Long temaId, String texto, Long autorId, String autorNombre,
            boolean bloqueado, String motivo, boolean temaBloqueado) {}
    public record Bandeja(List<Elemento> temas, List<Elemento> comentarios) {}

    @GetMapping("/portada")
    public List<Resumen> portada() {
        return resumir(temas.findByBloqueadoFalseOrderByCreadoEnDescIdDesc(), false);
    }

    @GetMapping("/mis-temas")
    public List<Resumen> propios(@AuthenticationPrincipal Identidad identidad) {
        return resumir(temas.findByAutorIdOrderByCreadoEnDescIdDesc(identidad.usuarioId()), true);
    }

    private List<Resumen> resumir(List<Tema> lista, boolean propio) {
        var cantidades = comentarios.contarVisiblesPorTema().stream().collect(Collectors.toMap(
                ComentarioRepository.Conteo::getTemaId, ComentarioRepository.Conteo::getCantidad));
        return lista.stream().map(t -> new Resumen(TemaResponse.de(t), cantidades.getOrDefault(t.getId(), 0L),
                t.isBloqueado(), propio ? t.getMotivoBloqueo() : null)).toList();
    }

    @GetMapping("/moderacion")
    public Bandeja bandeja() {
        var publicaciones = temas.findAll().stream().map(t -> new Elemento("topic", t.getId(), t.getId(),
                t.getTitulo(), t.getAutorId(), t.getAutorNombre(), t.isBloqueado(), t.getMotivoBloqueo(), false)).toList();
        var respuestas = comentarios.findAll().stream().map(c -> new Elemento("comment", c.getId(), c.getTema().getId(),
                c.getContenido(), c.getAutorId(), c.getAutorNombre(), c.isBloqueado(), c.getMotivoBloqueo(), c.getTema().isBloqueado())).toList();
        return new Bandeja(publicaciones, respuestas);
    }
}
