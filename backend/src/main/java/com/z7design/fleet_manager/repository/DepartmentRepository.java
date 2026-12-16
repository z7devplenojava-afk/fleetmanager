package com.z7design.fleet_manager.repository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import com.z7design.fleet_manager.model.Department;

@Repository
public interface DepartmentRepository extends JpaRepository<Department, UUID> {
    
    /**
     * Busca departamentos ativos
     */
    List<Department> findByIsActiveTrue();
    
    /**
     * Busca por nome
     */
    List<Department> findByNameContainingIgnoreCase(String name);
    
    /**
     * Verifica se existe por nome
     */
    boolean existsByName(String name);

    /**
     * Busca global case-insensitive pelo nome exato ignorando filtro de tenant,
     * pois departments.name possui constraint UNIQUE global no banco.
     */
    @Query(value = "SELECT * FROM departments WHERE LOWER(TRIM(name)) = LOWER(TRIM(:name)) LIMIT 1", nativeQuery = true)
    Optional<Department> findByNameIgnoreCaseNative(@Param("name") String name);
} 
