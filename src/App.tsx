import { useState } from 'react'
import { Sidebar, type Page } from './components/Sidebar'
import { StepPanel } from './components/StepPanel'
import { AiModal, LibraryModal } from './components/Modals'
import { PrintBook } from './components/PrintBook'
import { Step1 } from './steps/Step1'
import { Step2 } from './steps/Step2'
import { Step3 } from './steps/Step3'
import { Step4 } from './steps/Step4'
import { Step5 } from './steps/Step5'
import { Step6 } from './steps/Step6'
import { Step7 } from './steps/Step7'
import { Step8 } from './steps/Step8'
import { DetailPageView } from './pages/DetailPageView'
import { AddonsView } from './pages/AddonsView'
import { AuthorView } from './pages/AuthorView'
import { AboutView } from './pages/AboutView'
import { Hero } from './components/Hero'
import { Emblem } from './components/Motif'
import { StoreProvider, useStore } from './store'
import { SessionProvider } from './session'
import { STEP_NAMES } from './components/StepPanel'

function Shell() {
  const { project, projects, ai, setAi, goStep, patch, newBook, openBook, deleteBook, toastMsg } = useStore()
  const [page, setPage] = useState<Page>('write')
  const [aiOpen, setAiOpen] = useState(false)
  const [libOpen, setLibOpen] = useState(false)
  const [drawer, setDrawer] = useState(false)

  const aiLabel = ai.provider === 'demo' ? '기본 엔진으로 쓰는 중' : ai.provider === 'web' ? `${ai.webTarget === 'chatgpt' ? 'ChatGPT' : ai.webTarget === 'gemini' ? 'Gemini' : 'Claude'} 웹 연동으로 쓰는 중` : `${ai.provider === 'gemini' ? 'Gemini' : ai.provider === 'anthropic' ? 'Claude' : 'OpenAI'}로 쓰는 중`

  function jump(step: number, sub: number) {
    if (step > 1 && project.topics.length === 0) {
      goStep(1, 1)
      return
    }
    if (step > 3 && project.chapters.length === 0) {
      goStep(3, 1)
      return
    }
    goStep(step, sub)
  }

  const sidebar = (
    <Sidebar
      page={page}
      onPage={(p) => {
        setPage(p)
        setDrawer(false)
      }}
      onAi={() => {
        setAiOpen(true)
        setDrawer(false)
      }}
      onLibrary={() => {
        setLibOpen(true)
        setDrawer(false)
      }}
      aiLabel={aiLabel}
      projectCount={projects.length}
      project={project}
      onNew={() => {
        newBook()
        setPage('write')
        setDrawer(false)
      }}
    />
  )

  return (
    <>
    <div className="app-shell min-h-screen bg-paper">
      <div className="flex">
        <aside className="sticky top-0 hidden h-screen w-[248px] shrink-0 lg:block">{sidebar}</aside>

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 border-b border-ink-line bg-paper/95 backdrop-blur lg:hidden">
            <div className="flex items-center justify-between gap-2 px-4 py-3">
              <div className="flex items-center gap-2">
                <button type="button" onClick={() => setDrawer(true)} aria-label="메뉴" className="rounded-lg p-1.5 text-[18px] leading-none text-ink-soft hover:bg-paper-warm">
                  ☰
                </button>
                <Emblem size={24} />
                <span className="font-serif text-[15px] font-bold text-navy">김작가 AI</span>
              </div>
              <div className="flex items-center gap-1.5">
                <button type="button" onClick={() => setAiOpen(true)} className="rounded-md border border-gold-line px-2.5 py-1 text-[11px] font-semibold text-navy">
                  AI
                </button>
              </div>
            </div>
            {page === 'write' && (
              <div className="px-4 pb-2">
                <StepPanel project={project} onJump={jump} compact />
              </div>
            )}
          </header>

          <div className="mx-auto flex w-full max-w-[1240px] gap-8 px-4 pb-16 pt-5 sm:px-6 lg:px-8 lg:pt-8">
            <main className="min-w-0 flex-1">
              {page === 'write' && (
                <>
                  {project.step === 1 && project.subStep <= 1 && <Hero project={project} onJump={(n) => jump(n, 1)} />}
                  {project.step === 1 && <Step1 />}
                  {project.step === 2 && <Step2 />}
                  {project.step === 3 && <Step3 />}
                  {project.step === 4 && <Step4 />}
                  {project.step === 5 && <Step5 />}
                  {project.step === 6 && <Step6 />}
                  {project.step === 7 && <Step7 />}
                  {project.step === 8 && <Step8 onDetail={() => setPage('detail')} onAddons={() => setPage('addons')} />}
                </>
              )}
              {page === 'detail' && <DetailPageView />}
              {page === 'addons' && <AddonsView />}
              {page === 'author' && <AuthorView key={project.id} />}
              {page === 'about' && <AboutView />}
            </main>

            {page === 'write' && <StepPanel project={project} onJump={jump} />}
          </div>

          <footer className="border-t border-ink-line px-6 py-6 text-center text-[11px] leading-relaxed text-ink-mute lg:hidden">
            {STEP_NAMES[project.step - 1]} · {project.title || '새 책'}
            <br />
            만든 원고는 이 브라우저에만 저장됩니다 · 제작: 김종엽 변호사
          </footer>
        </div>
      </div>

      {drawer && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-navy/50" onClick={() => setDrawer(false)} />
          <div className="absolute left-0 top-0 h-full w-[280px] max-w-[86vw] shadow-lift">
            {sidebar}
          </div>
        </div>
      )}

      <AiModal open={aiOpen} onClose={() => setAiOpen(false)} ai={ai} setAi={setAi} />
      <LibraryModal
        open={libOpen}
        onClose={() => setLibOpen(false)}
        projects={projects}
        currentId={project.id}
        onOpen={openBook}
        onDelete={(id) => {
          deleteBook(id)
          if (id === project.id) patch({})
        }}
        onNew={newBook}
      />

    </div>

      <PrintBook project={project} />

      {toastMsg && (
        <div className="no-print fixed bottom-6 left-1/2 z-50 max-w-[92vw] -translate-x-1/2 rounded-lg border border-gold-line/40 bg-navy px-4 py-2.5 text-center text-[12.5px] text-white shadow-lift">
          {toastMsg}
        </div>
      )}
    </>
  )
}

export default function App() {
  return (
    <SessionProvider>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </SessionProvider>
  )
}
