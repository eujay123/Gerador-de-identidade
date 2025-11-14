
import React, { useState, useCallback, useEffect } from 'react';
import { generateAutomaticPalette, generateMockupImage } from './services/geminiService';
import type { GenerationResponse, ColorInfo, SavedPalette } from './types';
import ColorPalette from './components/ColorPalette';
import MockupCard from './components/MockupCard';
import Loader from './components/Loader';
import ColorWheel from './components/ColorWheel';
import MockupDetailModal from './components/MockupDetailModal';
import AuthModal from './components/AuthModal';
import DashboardModal from './components/DashboardModal';
import Chatbot from './components/Chatbot';
import { supabase } from './lib/supabaseClient';
import type { Session } from '@supabase/supabase-js';

// --- Icon Components ---
const IconDrawer: React.FC<{className?: string}> = ({className}) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={className}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M19.5 14.25v-2.625a3.375 3.375 0 0 0-3.375-3.375h-1.5A1.125 1.125 0 0 1 13.5 7.125v-1.5a3.375 3.375 0 0 0-3.375-3.375H8.25m0 12.75h7.5m-7.5 3H12M10.5 2.25H5.625c-.621 0-1.125.504-1.125 1.125v17.25c0 .621.504 1.125 1.125 1.125h12.75c.621 0 1.125-.504 1.125-1.125V11.25a9 9 0 0 0-9-9Z" />
  </svg>
);

const IconLogin: React.FC<{className?: string}> = ({className}) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={className}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 9V5.25A2.25 2.25 0 0 1 10.5 3h6a2.25 2.25 0 0 1 2.25 2.25v13.5A2.25 2.25 0 0 1 16.5 21h-6a2.25 2.25 0 0 1-2.25-2.25V15M12 9l3 3m0 0-3 3m3-3H3.75" />
  </svg>
);

const IconLogout: React.FC<{className?: string}> = ({className}) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={className}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 9V5.25A2.25 2.25 0 0 0 13.5 3h-6a2.25 2.25 0 0 0-2.25 2.25v13.5A2.25 2.25 0 0 0 7.5 21h6a2.25 2.25 0 0 0 2.25-2.25V15m-3 0-3-3m0 0 3-3m-3 3H12" />
  </svg>
);

const IconBookmark: React.FC<{className?: string}> = ({className}) => (
  <svg xmlns="http://www.w3.org/2000/svg" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor" className={className}>
    <path strokeLinecap="round" strokeLinejoin="round" d="M17.593 3.322c1.1.128 1.907 1.077 1.907 2.185V21L12 17.5 4.5 21V5.507c0-1.108.806-2.057 1.907-2.185a48.507 48.507 0 0 1 11.186 0Z" />
  </svg>
);

const App: React.FC = () => {
  const [generatedData, setGeneratedData] = useState<GenerationResponse | null>(null);
  const [initialMockupImages, setInitialMockupImages] = useState<(string | null)[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedImage, setSelectedImage] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [showAuthModal, setShowAuthModal] = useState(false);
  const [showDashboardModal, setShowDashboardModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);


  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setSession(session);
      // Fecha os modais de autenticação ao fazer login/logout
      if (session) {
        setShowAuthModal(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);
  
  const loadImagesForPalette = useCallback(async (data: GenerationResponse) => {
    // Gera as imagens dos mockups sequencialmente para evitar erros de limite de taxa.
    const loadedImages: (string | null)[] = Array(data.mockups.length).fill(null);
    setInitialMockupImages([...loadedImages]); 

    for (let i = 0; i < data.mockups.length; i++) {
      try {
        const desc = data.mockups[i];
        const image = await generateMockupImage(desc, data.palette);
        loadedImages[i] = image;
        setInitialMockupImages([...loadedImages]); // Atualiza o estado a cada imagem carregada
      } catch (imgError) {
        console.error(`Erro ao gerar imagem para mockup "${data.mockups[i]}":`, imgError);
        // Mantém a imagem como nula em caso de erro, para que a UI não quebre.
      }
    }
  }, []);

  const handleGenerate = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    setGeneratedData(null);
    setInitialMockupImages([]);
    setSelectedImage(null);

    try {
      const result = await generateAutomaticPalette();
      setGeneratedData(result);
      await loadImagesForPalette(result);

    } catch (err) {
      setError('Ocorreu um erro ao gerar a paleta. Por favor, tente novamente.');
      console.error(err);
    } finally {
      setIsLoading(false);
    }
  }, [loadImagesForPalette]);

  const handleSavePalette = async () => {
    if (!session || !generatedData) return;
    setIsSaving(true);
    setError(null);
    try {
        const { error } = await supabase
            .from('palettes')
            .insert({ user_id: session.user.id, palette_data: generatedData });
        if (error) throw error;
        // Talvez mostrar uma notificação de sucesso
    } catch (error) {
        console.error('Erro ao salvar paleta:', error);
        setError('Não foi possível salvar a paleta. Tente novamente.');
    } finally {
        setIsSaving(false);
    }
  };
  
  const handleLoadSavedPalette = (paletteData: GenerationResponse) => {
    setGeneratedData(paletteData);
    setShowDashboardModal(false);
    setIsLoading(true);
    loadImagesForPalette(paletteData).finally(() => setIsLoading(false));
  };


  const handleMockupClick = (index: number) => {
    if (!initialMockupImages[index]) return;
    setSelectedImage(initialMockupImages[index]!);
  };

  const closeModal = () => {
    setSelectedImage(null);
  };
  
  const handleSignOut = async () => {
    await supabase.auth.signOut();
  };

  const IconSparkles: React.FC<{className?: string}> = ({className}) => (
    <svg xmlns="http://www.w3.org/2000/svg" className={className} viewBox="0 0 24 24" fill="currentColor">
        <path fillRule="evenodd" d="M9 4.5a.75.75 0 0 1 .721.544l.813 2.846a3.75 3.75 0 0 0 2.84 2.84l2.846.813a.75.75 0 0 1 0 1.442l-2.846.813a3.75 3.75 0 0 0-2.84 2.84l-.813 2.846a.75.75 0 0 1-1.442 0l-.813-2.846a3.75 3.75 0 0 0-2.84-2.84l-2.846-.813a.75.75 0 0 1 0-1.442l2.846-.813A3.75 3.75 0 0 0 7.466 7.89l.813-2.846A.75.75 0 0 1 9 4.5ZM18 1.5a.75.75 0 0 1 .728.568l.258 1.036a6 6 0 0 0 4.345 4.345l1.036.258a.75.75 0 0 1 0 1.456l-1.036.258a6 6 0 0 0-4.345 4.345l-.258 1.036a.75.75 0 0 1-1.456 0l-.258-1.036a6 6 0 0 0-4.345-4.345l-1.036-.258a.75.75 0 0 1 0-1.456l1.036-.258a6 6 0 0 0 4.345-4.345l.258-1.036A.75.75 0 0 1 18 1.5ZM16.5 15a.75.75 0 0 1 .712.558l.121.484a2.25 2.25 0 0 0 1.706 1.706l.484.121a.75.75 0 0 1 0 1.424l-.484.121a2.25 2.25 0 0 0-1.706 1.706l-.121.484a.75.75 0 0 1-1.424 0l-.121-.484a2.25 2.25 0 0 0-1.706-1.706l-.484-.121a.75.75 0 0 1 0-1.424l.484.121a2.25 2.25 0 0 0 1.706-1.706l.121-.484A.75.75 0 0 1 16.5 15Z" clipRule="evenodd" />
    </svg>
  );

  return (
    <>
      <div className="bg-[#F8F8F8] text-[#2C3E50] min-h-screen font-sans p-4 sm:p-6 lg:p-8">
        <div className="max-w-5xl mx-auto">
          <header className="flex justify-between items-center mb-10">
            <div className="flex items-center gap-3">
              <IconSparkles className="w-8 h-8 text-[#2C3E50]" />
              <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#2C3E50] hidden sm:block">
                Gerador de Identidade
              </h1>
            </div>
            <div className="flex items-center gap-2">
              {session ? (
                <>
                  <button 
                    onClick={() => setShowDashboardModal(true)} 
                    className="p-2 rounded-full text-[#2C3E50] hover:bg-slate-200 transition-colors"
                    title="Minhas Paletas"
                    aria-label="Abrir minhas paletas salvas"
                  >
                    <IconDrawer className="w-6 h-6" />
                  </button>
                  <button 
                    onClick={handleSignOut} 
                    className="p-2 rounded-full text-[#2C3E50] hover:bg-slate-200 transition-colors"
                    title="Sair"
                    aria-label="Sair da conta"
                  >
                    <IconLogout className="w-6 h-6" />
                  </button>
                </>
              ) : (
                <button 
                  onClick={() => setShowAuthModal(true)} 
                  className="p-2 rounded-full text-[#2C3E50] hover:bg-slate-200 transition-colors"
                  title="Entrar ou criar conta"
                  aria-label="Entrar ou criar uma conta"
                >
                  <IconLogin className="w-6 h-6" />
                </button>
              )}
            </div>
          </header>

          <main>
            <div className="text-center mb-10">
                <h2 className="text-4xl sm:text-5xl font-bold tracking-tight text-[#2C3E50]">
                  Crie sua Identidade Visual
                </h2>
                <p className="text-gray-600 text-lg mt-2">
                  Gere paletas de cores, descubra sua identidade de marca e visualize mockups com IA.
                </p>
            </div>

            <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-lg border border-gray-200">
              {error && <p className="text-red-600 text-center mb-4">{error}</p>}
                
                <div className="mb-8 flex justify-center">
                  <ColorWheel palette={generatedData?.palette ?? []} />
                </div>

                <div className="flex flex-col sm:flex-row gap-4">
                    <button
                    onClick={handleGenerate}
                    disabled={isLoading || isSaving}
                    className="w-full flex items-center justify-center gap-2 bg-[#2C3E50] hover:bg-slate-700 disabled:bg-slate-500 disabled:cursor-not-allowed text-white font-bold py-3 px-4 rounded-lg transition-all duration-300 transform hover:-translate-y-0.5 flex-grow"
                    >
                    {isLoading ? (
                        <>
                        <Loader />
                        Gerando...
                        </>
                    ) : (
                        <>
                        <IconSparkles className="w-5 h-5" />
                        Gerar Paleta
                        </>
                    )}
                    </button>
                    {session && generatedData && (
                        <button 
                            onClick={handleSavePalette}
                            disabled={isSaving || isLoading}
                            className="sm:w-auto flex items-center justify-center p-3 bg-slate-200 hover:bg-slate-300 disabled:bg-slate-400 disabled:cursor-not-allowed rounded-lg transition-all duration-300"
                            title="Salvar Paleta"
                            aria-label="Salvar paleta atual"
                        >
                            {isSaving ? <Loader /> : <IconBookmark className="w-6 h-6 text-[#2C3E50]" />}
                        </button>
                    )}
                </div>
            </div>

            {isLoading && !generatedData && (
              <div className="text-center p-10">
                  <div role="status">
                      <Loader />
                      <p className="mt-2 text-gray-500">A IA está criando algo incrível para você...</p>
                  </div>
              </div>
            )}
            
            {generatedData && (
              <div className="mt-12 animate-fade-in">
                <section className="mb-12">
                  <h2 className="text-3xl font-bold text-center mb-8">Sua Paleta de Cores</h2>
                  <ColorPalette palette={generatedData.palette} />
                </section>

                <section className="mb-12">
                  <h2 className="text-3xl font-bold text-center mb-8">Análise da Identidade da Marca</h2>
                  <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-lg border border-gray-200 max-w-3xl mx-auto">
                    <p className="text-gray-700 whitespace-pre-wrap leading-relaxed">{generatedData.identityExplanation}</p>
                  </div>
                </section>

                <section>
                  <h2 className="text-3xl font-bold text-center mb-8">Ideias de Mockups</h2>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-8">
                    {generatedData.mockups.map((desc, index) => (
                       <MockupCard
                        key={index}
                        description={desc}
                        imageUrl={initialMockupImages[index] ?? null}
                        onClick={() => handleMockupClick(index)}
                      />
                    ))}
                  </div>
                </section>
              </div>
            )}
          </main>
          <footer className="text-center mt-12 text-gray-500 text-sm">
            <p>Powered by Gemini AI</p>
          </footer>
        </div>
      </div>
      {selectedImage && (
        <MockupDetailModal
          imageUrl={selectedImage}
          onClose={closeModal}
        />
      )}
      {showAuthModal && <AuthModal onClose={() => setShowAuthModal(false)} />}
      {showDashboardModal && <DashboardModal onClose={() => setShowDashboardModal(false)} onSelectPalette={handleLoadSavedPalette} />}
      <Chatbot />
    </>
  );
};

export default App;
