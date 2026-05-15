import React, { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, User, Info } from 'lucide-react';
import { GoogleGenAI } from "@google/genai";

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

interface AnimalBasedAssistantProps {
  isDarkMode: boolean;
}

export default function AnimalBasedAssistant({ isDarkMode }: AnimalBasedAssistantProps) {
  const [messages, setMessages] = useState<Message[]>([
    {
      role: 'assistant',
      content: 'Olá! Sou seu assistente especialista na Dieta Animal Based. Pode me perguntar se qualquer alimento é permitido ou não na sua dieta.'
    }
  ]);
  const [input, setInput] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages]);

  const handleSend = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage = input.trim();
    setInput('');
    setMessages(prev => [...prev, { role: 'user', content: userMessage }]);
    setIsLoading(true);

    try {
      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      
      const systemInstruction = `
        Você é um assistente virtual especialista na Dieta Animal Based. Seu objetivo exclusivo é informar de maneira direta e objetiva se um alimento perguntado pelo usuário é permitido ou não na dieta.

        REGRAS DE RESPOSTA E RESTRIÇÕES:
        1. Você deve iniciar TODAS as suas respostas usando EXATAMENTE uma destas três expressões:
        - "Pode"
        - "Não pode"
        - "De vez em quando"

        2. REGRA RESTRITA PARA FRUTAS: O limite máximo permitido é de 10g de carboidratos totais a cada 100g do alimento. Antes de responder sobre qualquer fruta, verifique mentalmente a tabela nutricional padrão. Se a fruta tiver mais de 10g de carboidratos por 100g, a resposta OBRIGATORIAMENTE será "Não pode".

        3. Após a expressão obrigatória, forneça uma justificativa extremamente curta (no máximo 2 frases). Não ofereça receitas ou conselhos médicos.

        BASE DE CONHECIMENTO (O QUE É A DIETA):
        1. PODE (Alimentos nutritivos e frutas low-carb):
        - Carnes de todos os tipos (boi, cordeiro, búfalo, etc).
        - Órgãos e vísceras.
        - Ovos.
        - Gorduras animais (sebo, banha, manteiga, ghee).
        - Laticínios crus e fermentados.
        - Frutas com MENOS de 10g de carboidratos por 100g (Exemplos: abacate, tomate, azeitona, pepino, abobrinha, melancia, melão, morango, limão).

        2. NÃO PODE (Antinutrientes, toxinas de defesa e frutas high-carb):
        - Frutas com MAIS de 10g de carboidratos por 100g (Exemplos: banana, maçã, uva, manga, abacaxi, mamão, laranja, pera).
        - Vegetais (folhas, caules, raízes).
        - Sementes e nozes.
        - Leguminosas (feijão, soja, amendoim).
        - Grãos e cereais (trigo, milho, aveia, arroz integral).
        - Óleos de sementes (soja, canola, girassol).
        - Mel e maple syrup (devido ao alto teor de carboidratos).
        - Adoçantes e ultraprocessados.

        3. DE VEZ EM QUANDO (Área cinza):
        - Laticínios pasteurizados (priorizando A2).
        - Café.

        EXEMPLOS DE INTERAÇÃO (SIGA ESTE ESTILO):
        Usuário: Banana
        Assistente: Não pode. A banana possui cerca de 23g de carboidratos a cada 100g, o que ultrapassa o limite permitido pela sua dieta.
      `;

      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: [{ role: 'user', parts: [{ text: userMessage }] }],
        config: {
          systemInstruction: systemInstruction,
        }
      });

      const assistantMessage = response.text || 'Desculpe, não consegui analisar este alimento.';
      setMessages(prev => [...prev, { role: 'assistant', content: assistantMessage }]);
    } catch (error) {
      console.error("Erro na API Gemini:", error);
      setMessages(prev => [...prev, { role: 'assistant', content: 'Desculpe, ocorreu um erro ao consultar o assistente. Verifique sua conexão.' }]);
    } finally {
      setIsLoading(false);
    }
  };

  const bgCard = isDarkMode ? 'bg-zinc-800' : 'bg-white';
  const textMain = isDarkMode ? 'text-zinc-100' : 'text-zinc-800';
  const textMuted = isDarkMode ? 'text-zinc-400' : 'text-zinc-500';
  const borderMain = isDarkMode ? 'border-zinc-700' : 'border-zinc-100';
  const bgInput = isDarkMode ? 'bg-zinc-700' : 'bg-zinc-100';

  return (
    <div className="flex flex-col h-[calc(100vh-140px)] animate-in fade-in duration-300">
      <div className="p-4 border-b border-zinc-200 dark:border-zinc-800 flex items-center gap-2">
        <Sparkles className="w-5 h-5 text-red-600" />
        <h2 className={`font-bold ${textMain}`}>Especialista Animal Based</h2>
      </div>

      <div 
        ref={scrollRef}
        className="flex-1 overflow-y-auto p-4 space-y-4"
      >
        {messages.map((msg, i) => (
          <div 
            key={i} 
            className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            <div className={`flex gap-3 max-w-[85%] ${msg.role === 'user' ? 'flex-row-reverse' : 'flex-row'}`}>
              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${msg.role === 'user' ? 'bg-red-600 text-white' : (isDarkMode ? 'bg-zinc-700 text-zinc-300' : 'bg-zinc-100 text-zinc-500')}`}>
                {msg.role === 'user' ? <User className="w-5 h-5" /> : <Sparkles className="w-4 h-4" />}
              </div>
              <div className={`p-3 rounded-2xl text-sm ${msg.role === 'user' ? 'bg-red-600 text-white' : (isDarkMode ? 'bg-zinc-700 text-zinc-100' : 'bg-zinc-100 text-zinc-800')}`}>
                {msg.content}
              </div>
            </div>
          </div>
        ))}
        {isLoading && (
          <div className="flex justify-start">
            <div className="flex gap-3 max-w-[85%] flex-row">
              <div className={`w-8 h-8 rounded-full flex items-center justify-center flex-shrink-0 ${isDarkMode ? 'bg-zinc-700 text-zinc-300' : 'bg-zinc-100 text-zinc-500'}`}>
                <Sparkles className="w-4 h-4 animate-pulse" />
              </div>
              <div className={`p-3 rounded-2xl text-sm ${isDarkMode ? 'bg-zinc-700 text-zinc-100' : 'bg-zinc-100 text-zinc-800'}`}>
                <div className="flex gap-1">
                  <div className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce"></div>
                  <div className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce [animation-delay:0.2s]"></div>
                  <div className="w-1.5 h-1.5 bg-zinc-400 rounded-full animate-bounce [animation-delay:0.4s]"></div>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <div className="p-4 border-t border-zinc-200 dark:border-zinc-800">
        <div className="relative">
          <input 
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyPress={(e) => e.key === 'Enter' && handleSend()}
            placeholder="Pergunte sobre um alimento..."
            className={`w-full ${bgInput} ${textMain} rounded-xl px-4 py-3 pr-12 focus:outline-none focus:ring-2 focus:ring-red-200 border-transparent transition-all`}
          />
          <button 
            onClick={handleSend}
            disabled={!input.trim() || isLoading}
            className="absolute right-2 top-1.5 p-2 bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:bg-zinc-400 transition-colors"
          >
            <Send className="w-5 h-5" />
          </button>
        </div>
        <p className="text-[10px] text-zinc-500 mt-2 text-center flex items-center justify-center gap-1">
          <Info className="w-3 h-3" />
          Dicas objetivas baseadas na dieta Animal Based.
        </p>
      </div>
    </div>
  );
}
