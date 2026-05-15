import React, { useState } from 'react';
import { Html5Qrcode } from 'html5-qrcode';
import { X, Camera, Keyboard, Upload } from 'lucide-react';

interface BarcodeScannerProps {
  onResult: (result: string) => void;
  onClose: () => void;
  isDarkMode: boolean;
}

export default function BarcodeScanner({ onResult, onClose, isDarkMode }: BarcodeScannerProps) {
  const [error, setError] = useState<string>('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [manualCode, setManualCode] = useState('');
  const [mode, setMode] = useState<'scan' | 'manual'>('scan');

  const processFile = async (file: File) => {
    setIsProcessing(true);
    setError('');
    
    try {
      const html5QrCode = new Html5Qrcode("hidden-reader");
      // true = showImage (can help with debugging, but we keep it hidden)
      const decodedText = await html5QrCode.scanFile(file, false);
      onResult(decodedText);
    } catch (err) {
      console.error("Erro ao ler código:", err);
      setError("Não foi possível ler o código. Tente tirar uma foto mais de perto, com boa iluminação e foco no código de barras.");
    } finally {
      setIsProcessing(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFile(e.target.files[0]);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (manualCode.trim()) {
      onResult(manualCode.trim());
    }
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-zinc-900 text-white">
      <div className="flex items-center justify-between p-4 bg-zinc-950">
        <h2 className="text-lg font-bold">Código de Barras</h2>
        <button onClick={onClose} className="p-2 bg-zinc-800 rounded-full hover:bg-zinc-700">
          <X className="w-6 h-6" />
        </button>
      </div>
      
      <div className="flex-1 flex flex-col items-center justify-center p-6 max-w-md mx-auto w-full">
        {/* Hidden div required by html5-qrcode for processing */}
        <div id="hidden-reader" style={{ display: 'none' }}></div>

        <div className="flex gap-2 mb-8 w-full bg-zinc-800 p-1 rounded-xl">
          <button 
            onClick={() => setMode('scan')}
            className={`flex-1 py-2 rounded-lg font-semibold text-sm transition-colors ${mode === 'scan' ? 'bg-zinc-600 text-white' : 'text-zinc-400'}`}
          >
            Tirar Foto
          </button>
          <button 
            onClick={() => setMode('manual')}
            className={`flex-1 py-2 rounded-lg font-semibold text-sm transition-colors ${mode === 'manual' ? 'bg-zinc-600 text-white' : 'text-zinc-400'}`}
          >
            Digitar
          </button>
        </div>

        {mode === 'scan' ? (
          <div className="w-full flex flex-col items-center">
            <div className="bg-zinc-800 p-8 rounded-3xl w-full flex flex-col items-center justify-center border-2 border-dashed border-zinc-600 mb-6 relative overflow-hidden">
              {isProcessing ? (
                <div className="flex flex-col items-center py-8">
                  <div className="w-12 h-12 border-4 border-red-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                  <p className="font-bold text-lg">Analisando foto...</p>
                </div>
              ) : (
                <>
                  <Camera className="w-16 h-16 text-zinc-500 mb-4" />
                  <p className="text-center text-zinc-300 font-medium mb-6">
                    Tire uma foto nítida do código de barras
                  </p>
                  
                  <label className="bg-red-600 hover:bg-red-700 text-white px-6 py-4 rounded-xl font-bold flex items-center gap-2 cursor-pointer transition-colors w-full justify-center">
                    <Camera className="w-6 h-6" />
                    Abrir Câmera
                    <input 
                      type="file" 
                      accept="image/*" 
                      capture="environment" 
                      className="hidden" 
                      onChange={handleFileChange}
                    />
                  </label>

                  <label className="mt-4 text-zinc-400 hover:text-white flex items-center gap-2 cursor-pointer transition-colors text-sm font-semibold">
                    <Upload className="w-4 h-4" />
                    Ou enviar da galeria
                    <input 
                      type="file" 
                      accept="image/*" 
                      className="hidden" 
                      onChange={handleFileChange}
                    />
                  </label>
                </>
              )}
            </div>

            {error && (
              <div className="bg-red-900/50 border border-red-500/50 text-red-200 p-4 rounded-xl text-sm text-center w-full">
                {error}
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleManualSubmit} className="w-full flex flex-col items-center">
            <Keyboard className="w-16 h-16 text-zinc-600 mb-6" />
            <p className="text-center text-zinc-300 font-medium mb-6">
              Digite os números que aparecem abaixo do código de barras
            </p>
            
            <input
              type="number"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Ex: 789102030..."
              className="w-full bg-zinc-800 border-2 border-zinc-700 rounded-xl px-4 py-4 text-xl text-center text-white placeholder-zinc-500 focus:border-red-500 focus:outline-none mb-6"
              autoFocus
            />
            
            <button 
              type="submit"
              disabled={!manualCode.trim()}
              className="w-full bg-red-600 hover:bg-red-700 disabled:bg-zinc-700 disabled:text-zinc-500 text-white py-4 rounded-xl font-bold text-lg transition-colors"
            >
              Buscar Código
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
