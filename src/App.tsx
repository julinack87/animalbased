import React, { useState, useEffect, useMemo } from 'react';
import { Search, X, ChevronLeft, Plus, Minus, Home, Book, PieChart, Sun, Moon, PlusCircle, ScanLine } from 'lucide-react';
import tacoData from './data.json';
import BarcodeScanner from './components/BarcodeScanner';

interface Food {
  id: number | string;
  description: string;
  energy_kcal: number | string;
  protein_g: number | string;
  lipid_g: number | string;
  carbohydrate_g: number | string;
  source?: 'taco' | 'tbca' | 'openfoodfacts' | 'usda' | 'ibge';
}

type SourceFilter = 'all' | 'taco' | 'tbca' | 'openfoodfacts' | 'usda';

const SOURCE_META: Record<NonNullable<Food['source']>, {
  label: string;
  border: string;
  badgeLight: string;
  badgeDark: string;
}> = {
  taco: {
    label: 'TACO',
    border: 'border-emerald-500',
    badgeLight: 'bg-emerald-100 text-emerald-800',
    badgeDark: 'bg-emerald-900/50 text-emerald-300',
  },
  tbca: {
    label: 'TBCA USP',
    border: 'border-amber-500',
    badgeLight: 'bg-amber-100 text-amber-800',
    badgeDark: 'bg-amber-900/50 text-amber-300',
  },
  openfoodfacts: {
    label: 'Open Food Facts',
    border: 'border-blue-500',
    badgeLight: 'bg-blue-100 text-blue-800',
    badgeDark: 'bg-blue-900/50 text-blue-300',
  },
  usda: {
    label: 'USDA',
    border: 'border-purple-500',
    badgeLight: 'bg-purple-100 text-purple-800',
    badgeDark: 'bg-purple-900/50 text-purple-300',
  },
  ibge: {
    label: 'IBGE',
    border: 'border-cyan-500',
    badgeLight: 'bg-cyan-100 text-cyan-800',
    badgeDark: 'bg-cyan-900/50 text-cyan-300',
  },
};

const normalizeStr = (s: string) => {
  let norm = s.toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
  // Padroniza as várias escritas de mussarela
  norm = norm.replace(/mussarela|mucarela|mozzarella|mozarela/g, 'mussarela');
  return norm.trim();
};

interface ConsumedItem {
  id: string;
  food: Food;
  grams: number;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<'home' | 'diary' | 'search'>('home');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [grams, setGrams] = useState<number>(100);
  
  // Estado dos alimentos consumidos
  const [consumedItems, setConsumedItems] = useState<ConsumedItem[]>([]);

  // Meta diária
  const [dailyGoal, setDailyGoal] = useState<number>(2000);
  const [isEditingGoal, setIsEditingGoal] = useState(false);

  // Tema Escuro
  const [isDarkMode, setIsDarkMode] = useState(false);

  // Open Food Facts / USDA API
  const [apiResults, setApiResults] = useState<Food[]>([]);
  const [isSearchingApi, setIsSearchingApi] = useState(false);
  const [isScanning, setIsScanning] = useState(false);
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');

  // Tabela TBCA USP (carregada sob demanda de /tbcaData.json)
  const [tbcaData, setTbcaData] = useState<Food[]>([]);
  const [isLoadingTbca, setIsLoadingTbca] = useState(false);
  
  // Estado para edição
  const [editingItem, setEditingItem] = useState<ConsumedItem | null>(null);

  const data: Food[] = useMemo(
    () => (tacoData as Food[]).map((food) => ({ ...food, source: 'taco' as const })),
    []
  );

  // Carregar TBCA USP ao iniciar
  useEffect(() => {
    let active = true;
    const loadTbca = async () => {
      setIsLoadingTbca(true);
      try {
        const res = await fetch('/tbcaData.json');
        if (!res.ok) throw new Error('Falha ao carregar TBCA USP');
        const json = await res.json();
        if (active && Array.isArray(json)) {
          setTbcaData(json.map((food: Food) => ({ ...food, source: 'tbca' as const })));
        }
      } catch (e) {
        console.error('Erro ao carregar tabela TBCA USP', e);
      } finally {
        if (active) setIsLoadingTbca(false);
      }
    };
    loadTbca();
    return () => { active = false; };
  }, []);

  // Carregar dados do localStorage
  useEffect(() => {
    const savedItems = localStorage.getItem('mfp_clone_items');
    const savedGoal = localStorage.getItem('mfp_daily_goal');
    const savedTheme = localStorage.getItem('mfp_theme');
    const savedDate = localStorage.getItem('mfp_last_date');
    const today = new Date().toLocaleDateString();
    
    if (savedDate !== today) {
      // Novo dia, zerar itens
      setConsumedItems([]);
      localStorage.setItem('mfp_last_date', today);
    } else if (savedItems) {
      try { setConsumedItems(JSON.parse(savedItems)); } catch (e) { console.error("Erro ao ler itens", e); }
    }

    if (savedGoal) {
      try { setDailyGoal(JSON.parse(savedGoal)); } catch (e) { console.error("Erro ao ler meta", e); }
    }
    if (savedTheme === 'dark') {
      setIsDarkMode(true);
    }
  }, []);

  // Salvar no localStorage
  useEffect(() => {
    localStorage.setItem('mfp_clone_items', JSON.stringify(consumedItems));
    localStorage.setItem('mfp_last_date', new Date().toLocaleDateString());
  }, [consumedItems]);

  useEffect(() => {
    localStorage.setItem('mfp_daily_goal', JSON.stringify(dailyGoal));
  }, [dailyGoal]);

  useEffect(() => {
    localStorage.setItem('mfp_theme', isDarkMode ? 'dark' : 'light');
  }, [isDarkMode]);

  useEffect(() => {
    if (selectedFood && !editingItem) setGrams(100);
  }, [selectedFood, editingItem]);

  // Filtro de busca local (TACO + TBCA USP)
  const filteredData = useMemo(() => {
    if (sourceFilter === 'openfoodfacts' || sourceFilter === 'usda') return [];
    if (!searchQuery.trim()) return [];

    let pool: Food[] = [];
    if (sourceFilter === 'taco') {
      pool = data;
    } else if (sourceFilter === 'tbca') {
      pool = tbcaData;
    } else {
      pool = [...data, ...tbcaData];
    }

    if (pool.length === 0) return [];

    const query = normalizeStr(searchQuery);
    const queryTerms = query.split(/\s+/).filter(term => term.length > 0);
    
    if (queryTerms.length === 0) return [];

    const scoredResults = pool.map(food => {
      if (!food || !food.description) return { food, score: 0 };
      const desc = normalizeStr(food.description);
      
      let score = 0;
      if (desc === query) {
        score = 100;
      } else if (desc.startsWith(query)) {
        score = 80;
      } else if (desc.includes(query)) {
        score = 60;
      } else {
        const matchesCount = queryTerms.filter(term => desc.includes(term)).length;
        if (matchesCount === queryTerms.length) {
          score = 40;
        } else if (queryTerms.length > 1 && matchesCount >= queryTerms.length * 0.5) {
          score = 20;
        }
      }
      
      return { food, score };
    }).filter(item => item.score > 0);

    return scoredResults
      .sort((a, b) => b.score - a.score || a.food.description.length - b.food.description.length)
      .map(item => item.food)
      .slice(0, 60);
  }, [data, tbcaData, searchQuery, sourceFilter]);

  // Busca nas APIs externas (Open Food Facts + USDA)
  useEffect(() => {
    const trimmedQuery = searchQuery.trim();
    
    // Não consulta APIs externas se o filtro for apenas tabela local
    if (sourceFilter === 'taco' || sourceFilter === 'tbca') {
      setApiResults([]);
      setIsSearchingApi(false);
      return;
    }

    // Se a busca estiver vazia ou for muito curta, limpa os resultados
    if (!trimmedQuery || trimmedQuery.length < 3) {
      setApiResults([]);
      setIsSearchingApi(false);
      return;
    }

    const controller = new AbortController();
    let cancelled = false;

    const searchApi = async () => {
      setIsSearchingApi(true);
      try {
        const isBarcode = /^\d+$/.test(trimmedQuery) && trimmedQuery.length >= 8;
        const shouldSearchOff = sourceFilter === 'all' || sourceFilter === 'openfoodfacts';
        const shouldSearchUsda = !isBarcode && (sourceFilter === 'all' || sourceFilter === 'usda');

        let openFoodFactsProducts: any[] = [];
        let usdaProducts: Food[] = [];

        const tasks: Promise<void>[] = [];

        if (shouldSearchOff) {
          const url = isBarcode
            ? `https://world.openfoodfacts.org/api/v0/product/${trimmedQuery}.json`
            : `https://br.openfoodfacts.org/cgi/search.pl?search_terms=${encodeURIComponent(trimmedQuery)}&search_simple=1&action=process&json=1&page_size=24`;

          tasks.push(
            fetch(url, { signal: controller.signal })
              .then(async (res) => {
                if (!res.ok) return;
                const json = await res.json();
                if (isBarcode && json.product) openFoodFactsProducts = [json.product];
                else if (json.products) openFoodFactsProducts = json.products;
              })
              .catch((e) => {
                if (e?.name !== 'AbortError') console.error('OpenFoodFacts Error', e);
              })
          );
        }

        if (shouldSearchUsda) {
          tasks.push(
            fetch(`https://api.nal.usda.gov/fdc/v1/foods/search?api_key=DEMO_KEY&query=${encodeURIComponent(trimmedQuery)}&pageSize=15`, { signal: controller.signal })
              .then(async (res) => {
                if (!res.ok) return;
                const usdaJson = await res.json();
                if (usdaJson.foods) {
                  usdaProducts = usdaJson.foods.map((pf: any) => {
                    const getNutrient = (name: string) => {
                      const nut = pf.foodNutrients?.find((n: any) => n.nutrientName?.toLowerCase().includes(name.toLowerCase()));
                      return nut ? nut.value : 0;
                    };
                    return {
                      id: `usda_${pf.fdcId}`,
                      description: pf.description,
                      energy_kcal: getNutrient('energy'),
                      protein_g: getNutrient('protein'),
                      lipid_g: getNutrient('lipid'),
                      carbohydrate_g: getNutrient('carbohydrate'),
                      source: 'usda' as const
                    };
                  });
                }
              })
              .catch((e) => {
                if (e?.name !== 'AbortError') console.error('USDA Error', e);
              })
          );
        }

        await Promise.all(tasks);

        if (cancelled) return;

        let mappedResults: Food[] = [];
        if (openFoodFactsProducts && openFoodFactsProducts.length > 0) {
          mappedResults = openFoodFactsProducts.map((p: any) => {
            const nutriments = p.nutriments || {};
            const getVal = (keys: string[]) => {
              for (const k of keys) {
                if (nutriments[k] !== undefined && nutriments[k] !== null) return nutriments[k];
              }
              return 0;
            };

            return {
              id: `api_${p.code || p._id || Math.random()}`,
              description: p.product_name_pt || p.product_name || p.product_name_en || 'Produto sem nome',
              energy_kcal: getVal(['energy-kcal_100g', 'energy-kcal_serving', 'energy-kcal_value']),
              protein_g: getVal(['proteins_100g', 'proteins_serving', 'proteins_value']),
              lipid_g: getVal(['fat_100g', 'fat_serving', 'fat_value']),
              carbohydrate_g: getVal(['carbohydrates_100g', 'carbohydrates_serving', 'carbohydrates_value']),
              source: 'openfoodfacts' as const
            };
          }).filter((p: Food) => p.description !== 'Produto sem nome');
        }

        setApiResults([...mappedResults, ...usdaProducts]);
      } catch (error) {
        if (!cancelled) {
          console.error('Erro ao buscar na API', error);
          setApiResults([]);
        }
      } finally {
        if (!cancelled) setIsSearchingApi(false);
      }
    };

    const timeoutId = setTimeout(() => {
      searchApi();
    }, 500);
    return () => {
      cancelled = true;
      controller.abort();
      clearTimeout(timeoutId);
    };
  }, [searchQuery, sourceFilter]);

  // Funções de cálculo numérico
  const getNumericValue = (val: any, weight: number) => {
    if (val === "Tr" || val === "NA" || val === "" || val === null || val === undefined) return 0;
    const numVal = typeof val === 'number' ? val : parseFloat(val);
    if (isNaN(numVal)) return 0;
    return (numVal / 100) * (weight || 0);
  };

  const formatNumber = (num: number) => num.toFixed(0);
  const formatMacro = (num: number) => num.toFixed(1).replace('.', ',');

  const calculateValue = (val: any, weight: number = grams) => {
    if (val === "Tr") return "Traços";
    if (val === "NA" || val === "" || val === null || val === undefined) return "0";
    return formatNumber(getNumericValue(val, weight));
  };

  // Totais Globais
  const totals = useMemo(() => {
    return consumedItems.reduce((acc, item) => ({
      kcal: acc.kcal + getNumericValue(item.food.energy_kcal, item.grams),
      protein: acc.protein + getNumericValue(item.food.protein_g, item.grams),
      lipid: acc.lipid + getNumericValue(item.food.lipid_g, item.grams),
      carbs: acc.carbs + getNumericValue(item.food.carbohydrate_g, item.grams),
    }), { kcal: 0, protein: 0, lipid: 0, carbs: 0 });
  }, [consumedItems]);

  // Ações
  const handleAddFoodClick = () => {
    setSearchQuery('');
    setActiveTab('search');
  };

  const confirmAddFood = () => {
    if (!selectedFood || grams <= 0) return;
    
    if (editingItem) {
      // Atualizar item existente
      setConsumedItems(consumedItems.map(item => 
        item.id === editingItem.id ? { ...item, grams: grams } : item
      ));
      setEditingItem(null);
    } else {
      // Adicionar novo item
      const newItem: ConsumedItem = {
        id: Date.now().toString(),
        food: selectedFood,
        grams: grams
      };
      setConsumedItems([...consumedItems, newItem]);
    }
    
    setSelectedFood(null);
    setActiveTab('diary');
  };

  const handleEditItem = (item: ConsumedItem) => {
    setEditingItem(item);
    setSelectedFood(item.food);
    setGrams(item.grams);
  };

  const removeItem = (id: string) => {
    setConsumedItems(consumedItems.filter(item => item.id !== id));
  };

  // Classes baseadas no tema
  const bgMain = isDarkMode ? 'bg-zinc-900' : 'bg-zinc-50';
  const bgCard = isDarkMode ? 'bg-zinc-800' : 'bg-white';
  const textMain = isDarkMode ? 'text-zinc-100' : 'text-zinc-800';
  const textMuted = isDarkMode ? 'text-zinc-400' : 'text-zinc-500';
  const borderMain = isDarkMode ? 'border-zinc-700' : 'border-zinc-100';
  const borderHeader = isDarkMode ? 'border-zinc-800' : 'border-zinc-200';
  const bgInput = isDarkMode ? 'bg-zinc-700' : 'bg-zinc-100';
  const bgHover = isDarkMode ? 'hover:bg-zinc-700' : 'hover:bg-zinc-50';

  // Renderizadores de Telas
  const renderHome = () => {
    const remaining = dailyGoal - totals.kcal;
    const isOver = remaining < 0;

    const totalMacroKcal = (totals.carbs * 4) + (totals.protein * 4) + (totals.lipid * 9);
    const carbsPercent = totalMacroKcal > 0 ? Math.round(((totals.carbs * 4) / totalMacroKcal) * 100) : 0;
    const proteinPercent = totalMacroKcal > 0 ? Math.round(((totals.protein * 4) / totalMacroKcal) * 100) : 0;
    const lipidPercent = totalMacroKcal > 0 ? Math.round(((totals.lipid * 9) / totalMacroKcal) * 100) : 0;

    return (
      <div className="p-4 space-y-6 animate-in fade-in duration-300">
        {/* Resumo de Calorias */}
        <div className={`${bgCard} rounded-2xl p-5 shadow-sm border ${borderMain}`}>
          <div className="flex justify-between items-center mb-4">
            <h2 className={`text-lg font-bold ${textMain}`}>Resumo de Calorias</h2>
            {isEditingGoal ? (
              <div className="flex items-center gap-2">
                <input 
                  type="number" 
                  value={dailyGoal} 
                  onChange={(e) => setDailyGoal(Number(e.target.value))}
                  className={`w-20 p-1 text-center border ${borderMain} rounded-md text-sm outline-none focus:border-red-500 ${isDarkMode ? 'bg-zinc-700 text-white' : 'bg-white text-black'}`}
                  autoFocus
                />
                <button onClick={() => setIsEditingGoal(false)} className="text-xs bg-red-600 text-white px-2 py-1 rounded-md">Salvar</button>
              </div>
            ) : (
              <button onClick={() => setIsEditingGoal(true)} className={`text-xs ${isDarkMode ? 'text-red-400' : 'text-red-600'} font-semibold`}>Editar Meta</button>
            )}
          </div>
          
          <div className="flex items-center justify-between text-center mb-6">
            <div className="flex flex-col">
              <span className={`text-2xl font-bold ${textMain}`}>{dailyGoal}</span>
              <span className={`text-xs ${textMuted} uppercase font-semibold`}>Meta</span>
            </div>
            <div className={`text-xl font-bold ${isDarkMode ? 'text-zinc-600' : 'text-zinc-300'}`}>-</div>
            <div className="flex flex-col">
              <span className={`text-2xl font-bold ${isDarkMode ? 'text-red-400' : 'text-red-600'}`}>{formatNumber(totals.kcal)}</span>
              <span className={`text-xs ${textMuted} uppercase font-semibold`}>Alimentos</span>
            </div>
            <div className={`text-xl font-bold ${isDarkMode ? 'text-zinc-600' : 'text-zinc-300'}`}>=</div>
            <div className="flex flex-col">
              <span className={`text-2xl font-bold ${isOver ? 'text-red-500' : 'text-emerald-500'}`}>
                {Math.abs(remaining).toFixed(0)}
              </span>
              <span className={`text-xs ${textMuted} uppercase font-semibold`}>
                {isOver ? 'Excedido' : 'Restantes'}
              </span>
            </div>
          </div>

          {/* Barra de Progresso */}
          <div className={`w-full ${isDarkMode ? 'bg-zinc-700' : 'bg-zinc-100'} rounded-full h-2.5 mb-2 overflow-hidden`}>
            <div 
              className={`h-2.5 rounded-full ${isOver ? 'bg-red-500' : (isDarkMode ? 'bg-red-500' : 'bg-red-600')}`} 
              style={{ width: `${Math.min((totals.kcal / dailyGoal) * 100, 100)}%` }}
            ></div>
          </div>
        </div>

        {/* Nutrientes e Distribuição */}
        <div className={`${bgCard} rounded-2xl p-5 shadow-sm border ${borderMain}`}>
          <h2 className={`text-lg font-bold ${textMain} mb-4`}>Nutrientes</h2>
          
          <div className="grid grid-cols-3 gap-4 mb-5">
            <div className={`flex flex-col items-center p-3 ${isDarkMode ? 'bg-red-900/20' : 'bg-red-50'} rounded-xl`}>
              <span className={`text-sm font-semibold ${isDarkMode ? 'text-red-400' : 'text-red-800'} mb-1`}>Carbos</span>
              <span className={`text-xl font-bold ${isDarkMode ? 'text-red-400' : 'text-red-600'}`}>{formatMacro(totals.carbs)}g</span>
              <span className={`text-xs font-medium mt-1 ${isDarkMode ? 'text-red-300/70' : 'text-red-600/70'}`}>{carbsPercent}%</span>
            </div>
            <div className={`flex flex-col items-center p-3 ${isDarkMode ? 'bg-emerald-900/20' : 'bg-emerald-50'} rounded-xl`}>
              <span className={`text-sm font-semibold ${isDarkMode ? 'text-emerald-400' : 'text-emerald-800'} mb-1`}>Proteínas</span>
              <span className={`text-xl font-bold ${isDarkMode ? 'text-emerald-400' : 'text-emerald-600'}`}>{formatMacro(totals.protein)}g</span>
              <span className={`text-xs font-medium mt-1 ${isDarkMode ? 'text-emerald-300/70' : 'text-emerald-600/70'}`}>{proteinPercent}%</span>
            </div>
            <div className={`flex flex-col items-center p-3 ${isDarkMode ? 'bg-amber-900/20' : 'bg-amber-50'} rounded-xl`}>
              <span className={`text-sm font-semibold ${isDarkMode ? 'text-amber-400' : 'text-amber-800'} mb-1`}>Gorduras</span>
              <span className={`text-xl font-bold ${isDarkMode ? 'text-amber-400' : 'text-amber-600'}`}>{formatMacro(totals.lipid)}g</span>
              <span className={`text-xs font-medium mt-1 ${isDarkMode ? 'text-amber-300/70' : 'text-amber-600/70'}`}>{lipidPercent}%</span>
            </div>
          </div>

          {/* Barra empilhada */}
          <div className={`w-full h-3 rounded-full flex overflow-hidden ${isDarkMode ? 'bg-zinc-700' : 'bg-zinc-100'}`}>
            {totalMacroKcal > 0 ? (
              <>
                <div style={{ width: `${carbsPercent}%` }} className={isDarkMode ? 'bg-red-400' : 'bg-red-500'} title={`Carbos: ${carbsPercent}%`}></div>
                <div style={{ width: `${proteinPercent}%` }} className={isDarkMode ? 'bg-emerald-400' : 'bg-emerald-500'} title={`Proteínas: ${proteinPercent}%`}></div>
                <div style={{ width: `${lipidPercent}%` }} className={isDarkMode ? 'bg-amber-400' : 'bg-amber-500'} title={`Gorduras: ${lipidPercent}%`}></div>
              </>
            ) : (
              <div className={`w-full ${isDarkMode ? 'bg-zinc-700' : 'bg-zinc-100'}`}></div>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderDiary = () => {
    const mealKcal = consumedItems.reduce((acc, item) => acc + getNumericValue(item.food.energy_kcal, item.grams), 0);

    return (
      <div className="p-4 space-y-6 pb-24 animate-in fade-in duration-300">
        {/* Resumo Rápido no Topo do Diário */}
        <div className="bg-red-600 rounded-2xl p-4 text-white shadow-md flex justify-between items-center">
          <div>
            <div className="text-red-100 text-sm font-medium">Calorias Restantes</div>
            <div className="text-3xl font-bold">{Math.max(dailyGoal - totals.kcal, 0).toFixed(0)}</div>
          </div>
          <PieChart className="w-10 h-10 text-red-300 opacity-50" />
        </div>

        {/* Lista de Refeições */}
        <div className={`${bgCard} rounded-2xl shadow-sm border ${borderMain} overflow-hidden`}>
          <div className={`p-4 border-b ${borderMain} flex justify-between items-center ${isDarkMode ? 'bg-zinc-800/50' : 'bg-zinc-50/50'}`}>
            <h3 className={`font-bold ${textMain} text-lg`}>Consumo Diário</h3>
            <span className={`font-bold ${isDarkMode ? 'text-red-400' : 'text-red-600'}`}>{mealKcal.toFixed(0)} kcal</span>
          </div>
          
          <div className={`divide-y ${isDarkMode ? 'divide-zinc-700' : 'divide-zinc-100'}`}>
            {consumedItems.map(item => (
              <div key={item.id} className="p-4 flex justify-between items-center group">
                <button 
                  onClick={() => handleEditItem(item)}
                  className="flex-1 pr-4 text-left hover:opacity-75 transition-opacity"
                >
                  <h4 className={`font-semibold ${textMain} leading-tight`}>{item.food.description}</h4>
                  <div className={`text-sm ${textMuted} mt-1`}>
                    {item.grams}g • {formatMacro(getNumericValue(item.food.carbohydrate_g, item.grams))}g Carbos • {formatMacro(getNumericValue(item.food.protein_g, item.grams))}g Prot • {formatMacro(getNumericValue(item.food.lipid_g, item.grams))}g Gord
                  </div>
                </button>
                <div className="flex items-center gap-4">
                  <span className={`font-bold ${isDarkMode ? 'text-zinc-300' : 'text-zinc-700'}`}>{calculateValue(item.food.energy_kcal, item.grams)}</span>
                  <button 
                    onClick={() => removeItem(item.id)}
                    className={`${isDarkMode ? 'text-zinc-600 hover:text-red-500' : 'text-zinc-300 hover:text-red-500'} transition-colors p-1`}
                  >
                    <Minus className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <button 
            onClick={() => handleAddFoodClick()}
            className={`w-full p-4 text-left ${isDarkMode ? 'text-red-400 hover:bg-zinc-700' : 'text-red-600 hover:bg-red-50'} font-bold transition-colors flex items-center gap-2`}
          >
            <PlusCircle className="w-5 h-5" />
            Adicionar Alimento
          </button>
        </div>
      </div>
    );
  };

  const renderFoodItem = (food: Food) => {
    const sourceKey = food.source || 'taco';
    const meta = SOURCE_META[sourceKey] || SOURCE_META.taco;
    return (
      <button
        key={food.id}
        onClick={() => setSelectedFood(food)}
        className={`w-full text-left p-4 ${bgHover} transition-colors flex items-center justify-between border-l-4 ${meta.border}`}
      >
        <div className="pr-4">
          <h3 className={`font-semibold ${textMain}`}>
            {food.description}
            <span className={`text-[10px] ml-2 px-2 py-0.5 rounded-full ${isDarkMode ? meta.badgeDark : meta.badgeLight} uppercase font-bold tracking-wider align-middle`}>
              {meta.label}
            </span>
          </h3>
          <div className={`text-sm ${textMuted} mt-1`}>
            {formatNumber(getNumericValue(food.energy_kcal, 100))} kcal, {formatMacro(getNumericValue(food.carbohydrate_g, 100))}g Carbos
          </div>
        </div>
        <PlusCircle className={`w-6 h-6 ${isDarkMode ? 'text-red-400' : 'text-red-600'} flex-shrink-0`} />
      </button>
    );
  };

  const renderSearch = () => {
    const isBarcodeQuery = /^\d+$/.test(searchQuery.trim());
    const filterOptions: { id: SourceFilter; label: string }[] = [
      { id: 'all', label: 'Todas' },
      { id: 'tbca', label: 'TBCA USP' },
      { id: 'taco', label: 'TACO' },
      { id: 'openfoodfacts', label: 'Open Food Facts' },
      { id: 'usda', label: 'USDA' },
    ];

    return (
      <div className={`fixed inset-0 ${bgCard} z-50 flex flex-col animate-in slide-in-from-right duration-300`}>
        {/* Header da Busca */}
        <div className="bg-red-600 text-white p-4 pt-6 shadow-md flex items-center gap-3">
          <button onClick={() => setActiveTab('diary')} className="p-1 hover:bg-red-700 rounded-full transition-colors">
            <ChevronLeft className="w-7 h-7" />
          </button>
          <div className="flex-1">
            <h2 className="font-bold text-lg leading-tight">Buscar</h2>
            <p className="text-red-200 text-xs">Adicionar alimento</p>
          </div>
        </div>

        {/* Barra de Pesquisa e Filtro de Fontes */}
        <div className={`p-4 pb-3 ${bgCard} border-b ${borderMain} shadow-sm z-10 space-y-3`}>
          <div className="relative flex items-center gap-2">
            <div className="relative flex-1">
              <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                <Search className={`h-5 w-5 ${textMuted}`} />
              </div>
              <input
                type="text"
                autoFocus
                className={`block w-full pl-10 pr-10 py-3 ${bgInput} border-transparent rounded-xl ${textMain} ${isDarkMode ? 'placeholder-zinc-500' : 'placeholder-zinc-500'} focus:${bgCard} focus:border-red-500 focus:ring-2 focus:ring-red-200 transition-all outline-none font-medium`}
                placeholder="Buscar alimento..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button 
                  onClick={() => setSearchQuery('')}
                  className={`absolute inset-y-0 right-0 pr-3 flex items-center ${textMuted} hover:${textMain}`}
                >
                  <X className="h-5 w-5" />
                </button>
              )}
            </div>
            <button
              onClick={() => setIsScanning(true)}
              className={`p-3 rounded-xl ${bgInput} hover:${bgHover} ${textMuted} hover:${textMain} transition-colors border border-transparent focus:border-red-500 focus:ring-2 focus:ring-red-200 outline-none`}
              aria-label="Escanear código de barras"
            >
              <ScanLine className="h-5 w-5" />
            </button>
          </div>

          <div className="flex gap-2 overflow-x-auto pb-1">
            {filterOptions.map((opt) => {
              const active = sourceFilter === opt.id;
              return (
                <button
                  key={opt.id}
                  onClick={() => setSourceFilter(opt.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap transition-colors border ${
                    active
                      ? 'bg-red-600 text-white border-red-600'
                      : isDarkMode
                        ? 'bg-zinc-800 text-zinc-300 border-zinc-700 hover:bg-zinc-700'
                        : 'bg-zinc-50 text-zinc-600 border-zinc-200 hover:bg-zinc-100'
                  }`}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Resultados */}
        <div className={`flex-1 overflow-y-auto ${bgMain}`}>
          {searchQuery.trim() === '' ? (
            <div className={`p-8 text-center ${textMuted}`}>
              <Search className="w-12 h-12 mx-auto mb-3 opacity-20" />
              <p>Digite o nome de um alimento para buscar na TACO, TBCA USP, Open Food Facts e USDA.</p>
              {tbcaData.length > 0 && (
                <p className="text-xs mt-3 opacity-75">
                  Bases locais prontas: {data.length} itens TACO • {tbcaData.length} itens TBCA USP
                </p>
              )}
              {isLoadingTbca && (
                <p className="text-xs mt-3 opacity-75">Carregando tabela TBCA USP...</p>
              )}
            </div>
          ) : (
            <div className={`divide-y ${isDarkMode ? 'divide-zinc-700' : 'divide-zinc-100'} ${bgCard}`}>
              {/* Resultados da API (Prioridade se for código de barras) */}
              {isBarcodeQuery && apiResults.map(renderFoodItem)}

              {/* Resultados Locais (TACO + TBCA USP) */}
              {filteredData.map(renderFoodItem)}
              
              {isSearchingApi && (
                <div className={`p-8 text-center ${textMuted}`}>
                  <div className="w-6 h-6 border-2 border-red-600 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
                  <p>Buscando resultados externos...</p>
                </div>
              )}

              {/* Resultados API (Se não for código de barras, aparecem depois das tabelas brasileiras) */}
              {!isBarcodeQuery && !isSearchingApi && apiResults.map(renderFoodItem)}

              {filteredData.length === 0 && !isSearchingApi && !isLoadingTbca && apiResults.length === 0 && (
                <div className={`p-8 text-center ${textMuted}`}>
                  Nenhum alimento encontrado.
                </div>
              )}

              <div className={`p-3 text-center text-[11px] ${textMuted}`}>
                Fontes: TBCA (USP/FoRC) • TACO (UNICAMP) • Open Food Facts • USDA
              </div>
            </div>
          )}
        </div>
        {/* Leitor de Código de Barras */}
        {isScanning && (
          <BarcodeScanner 
            isDarkMode={isDarkMode}
            onClose={() => setIsScanning(false)}
            onResult={(result) => {
              setSearchQuery(result);
              setIsScanning(false);
            }}
          />
        )}
      </div>
    );
  };

  return (
    <div className={`min-h-screen ${bgMain} font-sans ${textMain} flex flex-col transition-colors duration-200`}>
      {/* Header Principal (Visível na Home e Diary) */}
      {activeTab !== 'search' && (
        <header className={`${bgCard} sticky top-0 z-30 border-b ${borderHeader} shadow-sm px-4 py-4 flex items-center justify-between transition-colors duration-200`}>
          <h1 className={`text-xl font-black tracking-tight flex flex-col gap-0 ${isDarkMode ? 'text-red-400' : 'text-red-600'}`}>
            <span>ANIMAL BASED</span>
            <span className={`text-[10px] font-bold ${textMuted} uppercase tracking-widest`}>by Julinack</span>
          </h1>
          <button 
            onClick={() => setIsDarkMode(!isDarkMode)}
            className={`w-10 h-10 rounded-full flex items-center justify-center transition-colors ${isDarkMode ? 'bg-zinc-700 text-yellow-400 hover:bg-zinc-600' : 'bg-zinc-100 text-zinc-500 hover:bg-zinc-200'}`}
            aria-label="Alternar tema"
          >
            {isDarkMode ? <Sun className="w-5 h-5" /> : <Moon className="w-5 h-5" />}
          </button>
        </header>
      )}

      {/* Conteúdo Principal */}
      <main className="flex-1 max-w-md mx-auto w-full">
        {activeTab === 'home' && renderHome()}
        {activeTab === 'diary' && renderDiary()}
        {activeTab === 'search' && renderSearch()}
      </main>

      {/* Modal de Quantidade Global */}
      {selectedFood && (
        <div className="fixed inset-0 z-[60] flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="absolute inset-0 bg-zinc-900/80 backdrop-blur-sm transition-opacity" onClick={() => { setSelectedFood(null); setEditingItem(null); }} />
          
          <div className={`relative ${bgCard} w-full sm:max-w-md rounded-t-3xl sm:rounded-3xl shadow-2xl overflow-hidden animate-in slide-in-from-bottom-8 duration-200 flex flex-col`}>
            <div className="bg-red-600 p-5 pr-16 relative">
              <h3 className="text-lg font-bold text-white leading-tight">
                {editingItem ? 'Editar - ' : ''}{selectedFood.description}
              </h3>
              {selectedFood.source && SOURCE_META[selectedFood.source] && (
                <span className="inline-block mt-1 text-[10px] px-2 py-0.5 rounded-full bg-white/20 text-white uppercase font-bold tracking-wider">
                  {SOURCE_META[selectedFood.source].label}
                </span>
              )}
              <button 
                onClick={() => { setSelectedFood(null); setEditingItem(null); }}
                className="absolute top-5 right-5 text-red-200 hover:text-white transition-colors"
              >
                <X className="w-6 h-6" />
              </button>
            </div>

            <div className="p-6">
              <div className="flex items-center justify-center gap-4 mb-8">
                <div className="text-center">
                  <label className={`block text-sm font-bold ${textMuted} uppercase mb-2`}>Quantidade</label>
                  <div className="flex items-center justify-center border-b-2 border-red-600 pb-1">
                    <input 
                      type="number" 
                      min="0"
                      autoFocus
                      value={grams === 0 ? '' : grams}
                      onChange={(e) => setGrams(Number(e.target.value))}
                      className={`w-24 text-center bg-transparent text-4xl font-black ${textMain} outline-none`}
                      placeholder="0"
                    />
                    <span className={`text-xl font-bold ${textMuted} ml-1`}>g</span>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-2 mb-8 text-center">
                <div className={`${isDarkMode ? 'bg-zinc-700' : 'bg-zinc-50'} p-3 rounded-xl`}>
                  <div className={`text-xs font-bold ${textMuted} mb-1`}>Calorias</div>
                  <div className={`font-black ${textMain}`}>{calculateValue(selectedFood.energy_kcal)}</div>
                </div>
                <div className={`${isDarkMode ? 'bg-zinc-700' : 'bg-zinc-50'} p-3 rounded-xl`}>
                  <div className={`text-xs font-bold ${textMuted} mb-1`}>Carbos</div>
                  <div className={`font-black ${textMain}`}>{calculateValue(selectedFood.carbohydrate_g)}</div>
                </div>
                <div className={`${isDarkMode ? 'bg-zinc-700' : 'bg-zinc-50'} p-3 rounded-xl`}>
                  <div className={`text-xs font-bold ${textMuted} mb-1`}>Prot</div>
                  <div className={`font-black ${textMain}`}>{calculateValue(selectedFood.protein_g)}</div>
                </div>
                <div className={`${isDarkMode ? 'bg-zinc-700' : 'bg-zinc-50'} p-3 rounded-xl`}>
                  <div className={`text-xs font-bold ${textMuted} mb-1`}>Gord</div>
                  <div className={`font-black ${textMain}`}>{calculateValue(selectedFood.lipid_g)}</div>
                </div>
              </div>

              <button 
                onClick={confirmAddFood}
                className="w-full bg-red-600 hover:bg-red-700 text-white py-4 rounded-2xl font-bold text-lg flex items-center justify-center gap-2 transition-colors shadow-md"
              >
                {editingItem ? <Book className="w-6 h-6" /> : <Plus className="w-6 h-6" />}
                {editingItem ? 'Salvar Alterações' : 'Adicionar ao Diário'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation Bar */}
      {activeTab !== 'search' && (
        <nav className={`fixed bottom-0 left-0 right-0 ${bgCard} border-t ${borderHeader} pb-safe z-40 transition-colors duration-200`}>
          <div className="max-w-md mx-auto flex justify-around items-center h-16">
            <button 
              onClick={() => setActiveTab('home')}
              className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${activeTab === 'home' ? (isDarkMode ? 'text-red-400' : 'text-red-600') : `${textMuted} hover:${textMain}`}`}
            >
              <Home className={`w-6 h-6 ${activeTab === 'home' ? (isDarkMode ? 'fill-red-900/50' : 'fill-red-100') : ''}`} />
              <span className="text-[10px] font-bold uppercase tracking-wider">Início</span>
            </button>
            
            <button 
              onClick={() => setActiveTab('diary')}
              className={`flex flex-col items-center justify-center w-full h-full space-y-1 ${activeTab === 'diary' ? (isDarkMode ? 'text-red-400' : 'text-red-600') : `${textMuted} hover:${textMain}`}`}
            >
              <Book className={`w-6 h-6 ${activeTab === 'diary' ? (isDarkMode ? 'fill-red-900/50' : 'fill-red-100') : ''}`} />
              <span className="text-[10px] font-bold uppercase tracking-wider">Diário</span>
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
