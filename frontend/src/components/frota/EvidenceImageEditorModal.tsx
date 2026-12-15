'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Move, ZoomIn, ZoomOut, RotateCw, Maximize2, Minimize2, Crosshair, Check, X } from 'lucide-react';

interface EvidenceImageEditorModalProps {
    isOpen: boolean;
    imageSrc: string;
    photoLabel?: string;
    onClose: () => void;
    onSave: (file: File, previewDataUrl: string) => Promise<void> | void;
}

const CANVAS_W = 1280;
const CANVAS_H = 720;

export const EvidenceImageEditorModal: React.FC<EvidenceImageEditorModalProps> = ({
    isOpen,
    imageSrc,
    photoLabel = 'Evidência',
    onClose,
    onSave,
}) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const loadedImgRef = useRef<HTMLImageElement | null>(null);
    const dragRef = useRef<{ active: boolean; startX: number; startY: number; origPanX: number; origPanY: number }>({
        active: false,
        startX: 0,
        startY: 0,
        origPanX: 0,
        origPanY: 0,
    });

    const [isLoading, setIsLoading] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [scale, setScale] = useState(1);
    const [pan, setPan] = useState({ x: 0, y: 0 });
    const [rotation, setRotation] = useState(0);
    const [bgColor, setBgColor] = useState<'#ffffff' | '#111827'>('#ffffff');
    const [renderTick, setRenderTick] = useState(0);

    const computeBaseScales = (img: HTMLImageElement, rotDeg: number) => {
        const isQuarterTurn = rotDeg % 180 !== 0;
        const w = isQuarterTurn ? img.naturalHeight : img.naturalWidth;
        const h = isQuarterTurn ? img.naturalWidth : img.naturalHeight;
        if (!w || !h) return { fit: 1, cover: 1 };
        return {
            fit: Math.min(CANVAS_W / w, CANVAS_H / h),
            cover: Math.max(CANVAS_W / w, CANVAS_H / h),
        };
    };

    // Carrega imagem sem taint de CORS convertendo URLs locais/autenticadas via blob
    useEffect(() => {
        if (!isOpen || !imageSrc) return;
        let cancelled = false;
        let tempObjectUrl: string | null = null;

        const load = async () => {
            setIsLoading(true);
            setLoadError(null);
            loadedImgRef.current = null;

            try {
                let targetSrc = imageSrc;
                if (!imageSrc.startsWith('data:') && !imageSrc.startsWith('blob:')) {
                    const token = localStorage.getItem('token');
                    const headers: HeadersInit = token ? { Authorization: `Bearer ${token}` } : {};
                    const resp = await fetch(imageSrc, { headers, credentials: 'include' });
                    if (resp.ok) {
                        const blob = await resp.blob();
                        tempObjectUrl = URL.createObjectURL(blob);
                        targetSrc = tempObjectUrl;
                    }
                }

                const img = new Image();
                if (!targetSrc.startsWith('data:') && !targetSrc.startsWith('blob:')) {
                    img.crossOrigin = 'anonymous';
                }
                await new Promise<void>((resolve, reject) => {
                    img.onload = () => resolve();
                    img.onerror = () => reject(new Error('Não foi possível carregar a imagem para edição.'));
                    img.src = targetSrc;
                });

                if (cancelled) return;
                loadedImgRef.current = img;
                const { fit } = computeBaseScales(img, 0);
                setRotation(0);
                setScale(fit);
                setPan({ x: 0, y: 0 });
                setRenderTick(t => t + 1);
            } catch (err: any) {
                if (!cancelled) {
                    setLoadError(err?.message || 'Falha ao carregar imagem.');
                }
            } finally {
                if (!cancelled) setIsLoading(false);
            }
        };

        load();
        return () => {
            cancelled = true;
            if (tempObjectUrl) URL.revokeObjectURL(tempObjectUrl);
        };
    }, [isOpen, imageSrc]);

    // Redesenha preview em tempo real no canvas 1280x720
    useEffect(() => {
        const canvas = canvasRef.current;
        const img = loadedImgRef.current;
        if (!canvas || !img) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.save();
        ctx.fillStyle = bgColor;
        ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);

        ctx.translate(CANVAS_W / 2 + pan.x, CANVAS_H / 2 + pan.y);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.scale(scale, scale);
        ctx.drawImage(img, -img.naturalWidth / 2, -img.naturalHeight / 2);
        ctx.restore();
    }, [scale, pan, rotation, bgColor, renderTick]);

    const handleFit = () => {
        const img = loadedImgRef.current;
        if (!img) return;
        const { fit } = computeBaseScales(img, rotation);
        setScale(fit);
        setPan({ x: 0, y: 0 });
    };

    const handleCover = () => {
        const img = loadedImgRef.current;
        if (!img) return;
        const { cover } = computeBaseScales(img, rotation);
        setScale(cover);
        setPan({ x: 0, y: 0 });
    };

    const handleRotate = () => {
        const nextRot = (rotation + 90) % 360;
        setRotation(nextRot);
        const img = loadedImgRef.current;
        if (img) {
            const { fit } = computeBaseScales(img, nextRot);
            setScale(fit);
            setPan({ x: 0, y: 0 });
        }
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        dragRef.current = {
            active: true,
            startX: e.clientX,
            startY: e.clientY,
            origPanX: pan.x,
            origPanY: pan.y,
        };
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!dragRef.current.active || !canvasRef.current) return;
        const rect = canvasRef.current.getBoundingClientRect();
        if (!rect.width || !rect.height) return;
        const factorX = CANVAS_W / rect.width;
        const factorY = CANVAS_H / rect.height;
        const dx = (e.clientX - dragRef.current.startX) * factorX;
        const dy = (e.clientY - dragRef.current.startY) * factorY;
        setPan({
            x: dragRef.current.origPanX + dx,
            y: dragRef.current.origPanY + dy,
        });
    };

    const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
        dragRef.current.active = false;
        if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
        }
    };

    const handleSave = async () => {
        const canvas = canvasRef.current;
        if (!canvas || !loadedImgRef.current) return;
        setIsSaving(true);
        try {
            const blob = await new Promise<Blob | null>((resolve) =>
                canvas.toBlob(resolve, 'image/jpeg', 0.9)
            );
            if (!blob) throw new Error('Erro ao gerar imagem ajustada.');
            const dataUrl = canvas.toDataURL('image/jpeg', 0.9);
            const file = new File([blob], `evidencia-${Date.now()}.jpg`, { type: 'image/jpeg' });
            await onSave(file, dataUrl);
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => { if (!open) onClose(); }}>
            <DialogContent className="max-w-3xl bg-gray-950 border-gray-800 text-white z-[10120]">
                <DialogHeader>
                    <DialogTitle className="flex items-center gap-2 text-base font-bold text-white">
                        <Move className="h-4 w-4 text-cyan-400" />
                        Ajustar Posição e Enquadramento — {photoLabel}
                    </DialogTitle>
                </DialogHeader>

                <div className="space-y-3">
                    <p className="text-xs text-gray-400">
                        Arraste a imagem dentro do quadro ou ajuste o zoom para enquadrar todas as informações necessárias (exibição idêntica no cartão e no PDF).
                    </p>

                    <div className="relative w-full aspect-video rounded-lg overflow-hidden border-2 border-cyan-500/40 bg-black flex items-center justify-center select-none">
                        {isLoading && (
                            <span className="text-xs text-gray-400">Carregando imagem...</span>
                        )}
                        {loadError && (
                            <span className="text-xs text-red-400 px-4 text-center">{loadError}</span>
                        )}
                        <canvas
                            ref={canvasRef}
                            width={CANVAS_W}
                            height={CANVAS_H}
                            onPointerDown={handlePointerDown}
                            onPointerMove={handlePointerMove}
                            onPointerUp={handlePointerUp}
                            onPointerCancel={handlePointerUp}
                            onWheel={(e) => {
                                e.preventDefault();
                                const delta = e.deltaY < 0 ? 0.08 : -0.08;
                                setScale(s => Math.min(4, Math.max(0.15, Number((s + delta).toFixed(3)))));
                            }}
                            className={`w-full h-full block touch-none cursor-grab active:cursor-grabbing ${isLoading || loadError ? 'hidden' : ''}`}
                        />
                    </div>

                    {/* Controles de zoom, enquadramento e rotação */}
                    <div className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-lg bg-gray-900/80 border border-gray-800">
                        <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setScale(s => Math.max(0.15, Number((s - 0.1).toFixed(3))))}
                                className="h-7 w-7 p-0 border-gray-700 text-gray-300"
                                title="Diminuir zoom"
                            >
                                <ZoomOut className="h-3.5 w-3.5" />
                            </Button>
                            <input
                                type="range"
                                min={0.15}
                                max={4}
                                step={0.02}
                                value={scale}
                                onChange={(e) => setScale(parseFloat(e.target.value))}
                                className="flex-1 accent-cyan-500"
                            />
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setScale(s => Math.min(4, Number((s + 0.1).toFixed(3))))}
                                className="h-7 w-7 p-0 border-gray-700 text-gray-300"
                                title="Aumentar zoom"
                            >
                                <ZoomIn className="h-3.5 w-3.5" />
                            </Button>
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                            <Button type="button" size="sm" variant="outline" onClick={handleFit}
                                className="h-7 text-[11px] border-cyan-600/60 text-cyan-300 hover:bg-cyan-500/15"
                                title="Ajusta a imagem inteira dentro do quadro sem cortar nenhuma borda">
                                <Minimize2 className="h-3 w-3 mr-1" /> Inteira (Sem Corte)
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={handleCover}
                                className="h-7 text-[11px] border-gray-700 text-gray-300"
                                title="Preenche todo o quadro">
                                <Maximize2 className="h-3 w-3 mr-1" /> Preencher
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={() => setPan({ x: 0, y: 0 })}
                                className="h-7 text-[11px] border-gray-700 text-gray-300">
                                <Crosshair className="h-3 w-3 mr-1" /> Centralizar
                            </Button>
                            <Button type="button" size="sm" variant="outline" onClick={handleRotate}
                                className="h-7 text-[11px] border-gray-700 text-gray-300">
                                <RotateCw className="h-3 w-3 mr-1" /> Girar
                            </Button>
                            <Button type="button" size="sm" variant="outline"
                                onClick={() => setBgColor(c => c === '#ffffff' ? '#111827' : '#ffffff')}
                                className="h-7 text-[11px] border-gray-700 text-gray-300"
                                title="Alternar cor das margens (Branco ideal para impressão em PDF)">
                                Fundo: {bgColor === '#ffffff' ? 'Branco' : 'Escuro'}
                            </Button>
                        </div>
                    </div>
                </div>

                <DialogFooter className="gap-2">
                    <Button type="button" variant="outline" onClick={onClose} className="border-gray-700 text-gray-300">
                        <X className="h-4 w-4 mr-1" /> Cancelar
                    </Button>
                    <Button
                        type="button"
                        disabled={isLoading || isSaving || Boolean(loadError)}
                        onClick={handleSave}
                        className="bg-cyan-600 hover:bg-cyan-700 text-white font-semibold"
                    >
                        <Check className="h-4 w-4 mr-1" /> {isSaving ? 'Salvando...' : 'Aplicar Posição'}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
};
