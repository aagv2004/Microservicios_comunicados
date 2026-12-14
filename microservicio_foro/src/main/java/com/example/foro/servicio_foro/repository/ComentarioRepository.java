package com.example.foro.servicio_foro.repository;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import com.example.foro.servicio_foro.model.Comentario;

public interface ComentarioRepository extends JpaRepository<Comentario, Long> {
    Page<Comentario> findByTemaIdAndBloqueadoFalse(Long temaId, Pageable pageable);
    interface Conteo { Long getTemaId(); long getCantidad(); }

    @org.springframework.data.jpa.repository.Query("select c.tema.id as temaId, count(c) as cantidad from Comentario c where c.bloqueado = false group by c.tema.id")
    java.util.List<Conteo> contarVisiblesPorTema();
    boolean existsByTemaId(Long temaId);
}
