package com.z7design.fleet_manager.repository;

import com.z7design.fleet_manager.model.StockItem;
import com.z7design.fleet_manager.model.enums.StockCategory;
import jakarta.persistence.criteria.CriteriaBuilder;
import jakarta.persistence.criteria.CriteriaQuery;
import jakarta.persistence.criteria.Expression;
import jakarta.persistence.criteria.Path;
import jakarta.persistence.criteria.Predicate;
import jakarta.persistence.criteria.Root;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.CALLS_REAL_METHODS;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class StockItemFilterTest {

    @Test
    @DisplayName("findByFilters com parâmetros nulos gera Specification vazia sem CAST para boolean/bytea")
    @SuppressWarnings({"unchecked", "rawtypes"})
    void findByFiltersWithNullParamsProducesEmptyPredicateWithoutCast() {
        StockItemRepository repo = mock(StockItemRepository.class, CALLS_REAL_METHODS);
        when(repo.findAll(any(Specification.class), any(Pageable.class))).thenReturn(Page.empty());

        repo.findByFilters(null, null, null, null, null, PageRequest.of(0, 20));

        ArgumentCaptor<Specification<StockItem>> specCaptor = ArgumentCaptor.forClass(Specification.class);
        verify(repo).findAll(specCaptor.capture(), any(Pageable.class));

        Root<StockItem> root = mock(Root.class);
        CriteriaQuery<?> query = mock(CriteriaQuery.class);
        CriteriaBuilder cb = mock(CriteriaBuilder.class);
        Predicate expected = mock(Predicate.class);
        when(cb.and(any(Predicate[].class))).thenReturn(expected);

        Predicate actual = specCaptor.getValue().toPredicate(root, query, cb);
        assertEquals(expected, actual);

        ArgumentCaptor<Predicate[]> predCaptor = ArgumentCaptor.forClass(Predicate[].class);
        verify(cb).and(predCaptor.capture());
        assertEquals(0, predCaptor.getValue().length);
    }

    @Test
    @DisplayName("findByFilters com todos os filtros preenchidos cria exatamente 5 predicados")
    @SuppressWarnings({"unchecked", "rawtypes"})
    void findByFiltersWithAllParamsBuildsFivePredicates() {
        StockItemRepository repo = mock(StockItemRepository.class, CALLS_REAL_METHODS);
        when(repo.findAll(any(Specification.class), any(Pageable.class))).thenReturn(Page.empty());

        UUID unitId = UUID.randomUUID();
        repo.findByFilters(StockCategory.ACESSORIOS, true, unitId, true, "Filtro", PageRequest.of(0, 20));

        ArgumentCaptor<Specification<StockItem>> specCaptor = ArgumentCaptor.forClass(Specification.class);
        verify(repo).findAll(specCaptor.capture(), any(Pageable.class));

        Root<StockItem> root = mock(Root.class);
        Path anyPath = mock(Path.class);
        when(root.get(anyString())).thenReturn(anyPath);
        when(anyPath.get(anyString())).thenReturn(anyPath);

        CriteriaQuery<?> query = mock(CriteriaQuery.class);
        CriteriaBuilder cb = mock(CriteriaBuilder.class);
        Predicate p = mock(Predicate.class);
        Expression anyExpr = mock(Expression.class);
        when(cb.equal(any(), any())).thenReturn(p);
        when(cb.coalesce(any(Expression.class), any(Integer.class))).thenReturn(anyExpr);
        when(cb.coalesce(any(Expression.class), anyString())).thenReturn(anyExpr);
        when(cb.lessThanOrEqualTo(any(Expression.class), any(Expression.class))).thenReturn(p);
        when(cb.lower(any(Expression.class))).thenReturn(anyExpr);
        when(cb.like(any(Expression.class), anyString())).thenReturn(p);
        when(cb.or(any(Predicate[].class))).thenReturn(p);
        when(cb.and(any(Predicate[].class))).thenReturn(p);

        specCaptor.getValue().toPredicate(root, query, cb);

        ArgumentCaptor<Predicate[]> predCaptor = ArgumentCaptor.forClass(Predicate[].class);
        verify(cb).and(predCaptor.capture());
        assertEquals(5, predCaptor.getValue().length);
    }
}
