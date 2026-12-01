package com.z7design.fleet_manager.exception;

import lombok.extern.slf4j.Slf4j;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.context.request.WebRequest;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.ConstraintViolationException;
import org.springframework.dao.DataIntegrityViolationException;
import org.apache.catalina.connector.ClientAbortException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.support.MissingServletRequestPartException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;
import java.util.stream.Collectors;

@ControllerAdvice
@Slf4j
public class GlobalExceptionHandler {

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    public ResponseEntity<ErrorResponse> handleMethodNotSupported(HttpRequestMethodNotSupportedException ex, WebRequest request) {
        log.warn("Método HTTP não suportado em {}: {}", request.getDescription(false), ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.METHOD_NOT_ALLOWED.value())
                .error("METHOD_NOT_ALLOWED")
                .message("Método HTTP não permitido: " + ex.getMessage())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.METHOD_NOT_ALLOWED).body(errorResponse);
    }

    @ExceptionHandler(MaxUploadSizeExceededException.class)
    public ResponseEntity<ErrorResponse> handleMaxUploadSizeExceeded(MaxUploadSizeExceededException ex, WebRequest request) {
        log.warn("Upload excede tamanho máximo em {}: {}", request.getDescription(false), ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.PAYLOAD_TOO_LARGE.value())
                .error("PAYLOAD_TOO_LARGE")
                .message("O arquivo enviado excede o limite máximo permitido.")
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.PAYLOAD_TOO_LARGE).body(errorResponse);
    }

    @ExceptionHandler({MultipartException.class, MissingServletRequestPartException.class})
    public ResponseEntity<ErrorResponse> handleMultipartException(Exception ex, WebRequest request) {
        log.warn("Erro no processamento de upload/multipart em {}: {}", request.getDescription(false), ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.BAD_REQUEST.value())
                .error("BAD_REQUEST")
                .message("Falha na requisição multipart: " + ex.getMessage())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(errorResponse);
    }

    @ExceptionHandler(NoResourceFoundException.class)
    public ResponseEntity<ErrorResponse> handleNoResourceFound(NoResourceFoundException ex, WebRequest request) {
        log.warn("Recurso nao encontrado (static/route): {}", ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.NOT_FOUND.value())
                .error("NOT_FOUND")
                .message("O recurso solicitado nao foi encontrado.")
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorResponse);
    }

    @ExceptionHandler(ResourceNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleResourceNotFound(ResourceNotFoundException ex, WebRequest request) {
        log.warn("Recurso nÃ£o encontrado: {}", ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.NOT_FOUND.value())
                .error("RESOURCE_NOT_FOUND")
                .message(ex.getMessage())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorResponse);
    }

    @ExceptionHandler(BusinessException.class)
    public ResponseEntity<ErrorResponse> handleBusinessException(BusinessException ex, WebRequest request) {
        log.warn("Erro de negÃ³cio: {}", ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.CONFLICT.value())
                .error("BUSINESS_ERROR")
                .message(ex.getMessage())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.CONFLICT).body(errorResponse);
    }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ValidationErrorResponse> handleValidationException(MethodArgumentNotValidException ex,
            WebRequest request) {
        log.error("AGGRESSIVE_DEBUG: Validation Error at {} - Message: {}", request.getDescription(false),
                ex.getMessage(), ex);

        Map<String, String> fieldErrors = new HashMap<>();
        ex.getBindingResult().getAllErrors().forEach(error -> {
            String fieldName = ((FieldError) error).getField();
            String errorMessage = error.getDefaultMessage();
            fieldErrors.put(fieldName, errorMessage);
        });

        ValidationErrorResponse errorResponse = ValidationErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.BAD_REQUEST.value())
                .error("VALIDATION_ERROR")
                .message("Dados inválidos fornecidos: " + ex.getClass().getSimpleName())
                .path(request.getDescription(false).replace("uri=", ""))
                .fieldErrors(fieldErrors)
                .build();

        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(errorResponse);
    }

    @ExceptionHandler(ConstraintViolationException.class)
    public ResponseEntity<ValidationErrorResponse> handleConstraintViolation(ConstraintViolationException ex,
            WebRequest request) {
        log.error("AGGRESSIVE_DEBUG: Constraint Violation at {} - Message: {}", request.getDescription(false),
                ex.getMessage(), ex);

        Map<String, String> fieldErrors = ex.getConstraintViolations().stream()
                .collect(Collectors.toMap(
                        violation -> violation.getPropertyPath().toString(),
                        ConstraintViolation::getMessage));

        ValidationErrorResponse errorResponse = ValidationErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.BAD_REQUEST.value())
                .error("CONSTRAINT_VIOLATION")
                .message("Violação de restrições: " + ex.getClass().getSimpleName())
                .path(request.getDescription(false).replace("uri=", ""))
                .fieldErrors(fieldErrors)
                .build();

        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(errorResponse);
    }

    @ExceptionHandler(AccessDeniedException.class)
    public ResponseEntity<ErrorResponse> handleAccessDenied(AccessDeniedException ex, WebRequest request) {
        log.warn("Acesso negado: {}", ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.FORBIDDEN.value())
                .error("ACCESS_DENIED")
                .message("Acesso negado. VocÃª nÃ£o tem permissÃ£o para realizar esta operaÃ§Ã£o.")
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.FORBIDDEN).body(errorResponse);
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ErrorResponse> handleIllegalArgument(IllegalArgumentException ex, WebRequest request) {
        log.error("AGGRESSIVE_DEBUG: Illegal Argument at {} - Message: {}", request.getDescription(false),
                ex.getMessage(), ex);

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.BAD_REQUEST.value())
                .error("INVALID_ARGUMENT")
                .message(ex.getMessage())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(errorResponse);
    }

    @ExceptionHandler(org.springframework.http.converter.HttpMessageNotReadableException.class)
    public ResponseEntity<ErrorResponse> handleHttpMessageNotReadable(
            org.springframework.http.converter.HttpMessageNotReadableException ex, WebRequest request) {
        log.warn("Corpo da requisição JSON inválido em {}: {}", request.getDescription(false), ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.BAD_REQUEST.value())
                .error("BAD_REQUEST")
                .message("Formato de dados inválido na requisição: " + ex.getMostSpecificCause().getMessage())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(errorResponse);
    }

    @ExceptionHandler(org.springframework.web.method.annotation.MethodArgumentTypeMismatchException.class)
    public ResponseEntity<ErrorResponse> handleMethodArgumentTypeMismatch(
            org.springframework.web.method.annotation.MethodArgumentTypeMismatchException ex, WebRequest request) {
        log.warn("Parâmetro de requisição com tipo inválido em {}: {}", request.getDescription(false), ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.BAD_REQUEST.value())
                .error("BAD_REQUEST")
                .message("Parâmetro inválido '" + ex.getName() + "': " + ex.getValue())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(errorResponse);
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ErrorResponse> handleDataIntegrityViolation(DataIntegrityViolationException ex,
            WebRequest request) {
        Throwable root = org.springframework.core.NestedExceptionUtils.getMostSpecificCause(ex);
        String rootMsg = root != null && root.getMessage() != null ? root.getMessage() : "";
        String combined = (ex.getMessage() != null ? ex.getMessage() : "") + " " + rootMsg;
        log.warn("Violação de integridade de dados em {}: {}", request.getDescription(false), rootMsg.isEmpty() ? ex.getMessage() : rootMsg);

        String message = "Erro ao salvar dados. Verifique se os dados já existem no sistema.";

        String lower = combined.toLowerCase();
        if (lower.contains("vehicles_plate_key") || lower.contains("(plate)=") || lower.contains("chave (plate)")) {
            message = "Já existe um veículo cadastrado com esta placa";
        } else if (lower.contains("users_username_key") || lower.contains("(username)=") || lower.contains("chave (username)")) {
            message = "Nome de usuário já está em uso";
        } else if (lower.contains("users_email_key") || lower.contains("uk_users_email") || (lower.contains("email") && lower.contains("users_"))) {
            message = "Email já está em uso";
        } else if (lower.contains("cpf") && (lower.contains("employees") || lower.contains("drivers"))) {
            message = "CPF já cadastrado no sistema";
        } else if (lower.contains("cnpj") && lower.contains("clients")) {
            message = "CNPJ já cadastrado para este cliente";
        } else if (lower.contains("invoice_number") || lower.contains("invoices_uuid_invoice_number_key") || lower.contains("invoices_invoice_number_key")) {
            message = "Já existe uma fatura cadastrada com este número de nota fiscal";
        } else if (lower.contains("uq_suppliers_company_cnpj") || lower.contains("suppliers_cnpj_key")) {
            message = "Já existe um fornecedor cadastrado com este CNPJ";
        } else if (lower.contains("units_name_key") || lower.contains("uq_units_company_name")) {
            message = "Já existe uma unidade cadastrada com este nome";
        } else if (lower.contains("not-null") || lower.contains("valor nulo na coluna")) {
            message = "Campo obrigatório ausente ao salvar os dados: " + (rootMsg.isEmpty() ? "verifique os campos informados" : rootMsg);
        } else if (lower.contains("value too long") || lower.contains("valor muito longo")) {
            message = "Um dos campos excede o tamanho máximo permitido.";
        }

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.CONFLICT.value())
                .error("DATA_INTEGRITY_VIOLATION")
                .message(message)
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.CONFLICT).body(errorResponse);
    }

    @ExceptionHandler(org.springframework.transaction.TransactionSystemException.class)
    public ResponseEntity<ErrorResponse> handleTransactionSystemException(
            org.springframework.transaction.TransactionSystemException ex, WebRequest request) {
        log.warn("Erro de transação/integridade: {}", ex.getMessage());
        Throwable root = org.springframework.core.NestedExceptionUtils.getMostSpecificCause(ex);
        String message = root != null && root.getMessage() != null ? root.getMessage() : ex.getMessage();
        if (message.contains("violates foreign key constraint") || message.contains("chave estrangeira")) {
            message = "Não é possível realizar esta operação pois o registro possui dados vinculados em outros módulos do sistema.";
        }
        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.CONFLICT.value())
                .error("DATA_INTEGRITY_VIOLATION")
                .message(message)
                .path(request.getDescription(false).replace("uri=", ""))
                .build();
        return ResponseEntity.status(HttpStatus.CONFLICT).body(errorResponse);
    }

    @ExceptionHandler(ClientAbortException.class)
    public ResponseEntity<Void> handleClientAbortException(ClientAbortException ex, WebRequest request) {
        // ClientAbortException Ã© uma exceÃ§Ã£o normal quando o cliente cancela a
        // conexÃ£o
        // NÃ£o Ã© um erro real do servidor, entÃ£o apenas logamos em debug
        String path = request.getDescription(false);
        log.debug("Cliente cancelou a conexÃ£o para: {} - {}", path, ex.getMessage());

        // Retornar null para nÃ£o enviar resposta (a conexÃ£o jÃ¡ foi fechada)
        return null;
    }

    @ExceptionHandler(Exception.class)
    public ResponseEntity<ErrorResponse> handleGenericException(Exception ex, WebRequest request) {
        // Ignorar ClientAbortException no handler genÃ©rico (jÃ¡ tratado acima)
        if (ex instanceof ClientAbortException ||
                (ex.getCause() != null && ex.getCause() instanceof ClientAbortException)) {
            return null;
        }

        log.error("Erro interno do servidor: {}", ex.getMessage(), ex);

        // Log especÃ­fico para debugging
        String requestPath = request.getDescription(false);
        if (requestPath.contains("/auth/login")) {
            log.error("ERRO NO LOGIN - Classe da exceÃ§Ã£o: {}", ex.getClass().getName());
            log.error("ERRO NO LOGIN - Stack trace completo: ", ex);
            if (ex.getCause() != null) {
                log.error("ERRO NO LOGIN - Causa raiz: {}", ex.getCause().getMessage());
            }
        } else if (requestPath.contains("/work-posts/all")) {
            log.error("ERRO NO WORK-POSTS/ALL - Classe da exceÃ§Ã£o: {}", ex.getClass().getName());
            log.error("ERRO NO WORK-POSTS/ALL - Mensagem: {}", ex.getMessage());
            log.error("ERRO NO WORK-POSTS/ALL - Stack trace completo: ", ex);
            if (ex.getCause() != null) {
                log.error("ERRO NO WORK-POSTS/ALL - Causa raiz: {}", ex.getCause().getMessage());
                if (ex.getCause().getCause() != null) {
                    log.error("ERRO NO WORK-POSTS/ALL - Causa da causa: {}", ex.getCause().getCause().getMessage());
                }
            }
        }

        String errorMsg = (ex.getMessage() != null && !ex.getMessage().isBlank()) ? ex.getMessage() : "Erro interno do servidor. Tente novamente mais tarde.";
        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.INTERNAL_SERVER_ERROR.value())
                .error("INTERNAL_SERVER_ERROR")
                .message(errorMsg)
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body(errorResponse);
    }

    // ExceÃ§Ãµes especÃ­ficas do mÃ³dulo operacional
    @ExceptionHandler(EquipmentNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleEquipmentNotFound(EquipmentNotFoundException ex, WebRequest request) {
        log.warn("Equipamento nÃ£o encontrado: {}", ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.NOT_FOUND.value())
                .error("EQUIPMENT_NOT_FOUND")
                .message(ex.getMessage())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorResponse);
    }

    @ExceptionHandler(UnitNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleUnitNotFound(UnitNotFoundException ex, WebRequest request) {
        log.warn("Unidade nÃ£o encontrada: {}", ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.NOT_FOUND.value())
                .error("UNIT_NOT_FOUND")
                .message(ex.getMessage())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorResponse);
    }

    @ExceptionHandler(WorkPostNotFoundException.class)
    public ResponseEntity<ErrorResponse> handleWorkPostNotFound(WorkPostNotFoundException ex, WebRequest request) {
        log.warn("Posto de trabalho nÃ£o encontrado: {}", ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.NOT_FOUND.value())
                .error("WORK_POST_NOT_FOUND")
                .message(ex.getMessage())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.NOT_FOUND).body(errorResponse);
    }

    @ExceptionHandler(EquipmentAlreadyAssignedException.class)
    public ResponseEntity<ErrorResponse> handleEquipmentAlreadyAssigned(EquipmentAlreadyAssignedException ex,
            WebRequest request) {
        log.warn("Equipamento jÃ¡ atribuÃ­do: {}", ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.CONFLICT.value())
                .error("EQUIPMENT_ALREADY_ASSIGNED")
                .message(ex.getMessage())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.CONFLICT).body(errorResponse);
    }

    @ExceptionHandler(EquipmentExpiredException.class)
    public ResponseEntity<ErrorResponse> handleEquipmentExpired(EquipmentExpiredException ex, WebRequest request) {
        log.warn("Equipamento expirado: {}", ex.getMessage());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(HttpStatus.BAD_REQUEST.value())
                .error("EQUIPMENT_EXPIRED")
                .message(ex.getMessage())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(HttpStatus.BAD_REQUEST).body(errorResponse);
    }

    @ExceptionHandler(org.springframework.web.server.ResponseStatusException.class)
    public ResponseEntity<ErrorResponse> handleResponseStatusException(
            org.springframework.web.server.ResponseStatusException ex, WebRequest request) {
        log.warn("Validação/Requisição recusada ({}): {}", ex.getStatusCode(), ex.getReason());

        ErrorResponse errorResponse = ErrorResponse.builder()
                .timestamp(LocalDateTime.now())
                .status(ex.getStatusCode().value())
                .error(ex.getStatusCode().toString())
                .message(ex.getReason() != null ? ex.getReason() : ex.getMessage())
                .path(request.getDescription(false).replace("uri=", ""))
                .build();

        return ResponseEntity.status(ex.getStatusCode()).body(errorResponse);
    }
}
