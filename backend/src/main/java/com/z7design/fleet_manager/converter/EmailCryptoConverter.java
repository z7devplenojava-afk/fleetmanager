package com.z7design.fleet_manager.converter;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import javax.crypto.Cipher;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.Base64;

@Slf4j
@Component
@Converter(autoApply = false)
public class EmailCryptoConverter implements AttributeConverter<String, String> {

    private static final String ALGORITHM = "AES";

    // In production, this should come from environment variables or a vault.
    // Making it static/configurable for now.
    private static final String SECRET_KEY = "FleetManagerEmailSecretKey2026!!"; // Must be 16, 24, or 32 chars for AES

    @Override
    public String convertToDatabaseColumn(String attribute) {
        if (attribute == null) {
            return null;
        }
        if (attribute.isBlank()) {
            return attribute;
        }
        try {
            SecretKeySpec key = new SecretKeySpec(SECRET_KEY.getBytes(StandardCharsets.UTF_8), ALGORITHM);
            Cipher cipher = Cipher.getInstance(ALGORITHM);
            cipher.init(Cipher.ENCRYPT_MODE, key);
            byte[] encrypted = cipher.doFinal(attribute.getBytes(StandardCharsets.UTF_8));
            return Base64.getEncoder().encodeToString(encrypted);
        } catch (Exception e) {
            log.error("Erro ao criptografar senha de e-mail: {}", e.getMessage());
            throw new RuntimeException("Error encrypting email password", e);
        }
    }

    @Override
    public String convertToEntityAttribute(String dbData) {
        if (dbData == null) {
            return null;
        }
        if (dbData.isBlank()) {
            return dbData;
        }
        try {
            SecretKeySpec key = new SecretKeySpec(SECRET_KEY.getBytes(StandardCharsets.UTF_8), ALGORITHM);
            Cipher cipher = Cipher.getInstance(ALGORITHM);
            cipher.init(Cipher.DECRYPT_MODE, key);
            byte[] original = cipher.doFinal(Base64.getDecoder().decode(dbData));
            return new String(original, StandardCharsets.UTF_8);
        } catch (Exception e) {
            // Se falhar a decodificação (e.g. Base64 inválido, senha legada em texto puro
            // ou chave divergente), NÃO lançamos RuntimeException, pois isso aborta
            // a leitura JPA e quebra o Scheduled Task do EmailSyncWorker e consultas em lote.
            // Retorna o valor original armazenado no banco como fallback seguro.
            log.warn("Falha ao descriptografar senha de e-mail (possível senha legada em texto puro ou formato inválido). Utilizando valor original como fallback: {}", e.getMessage());
            return dbData;
        }
    }
}
