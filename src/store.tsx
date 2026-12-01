import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AiSettings, BookProject } from './types'

const PKEY = 'kimjakga.projects.v2'
const CUR = 'kimjakga.current.v2'
const AKEY = 'kimjakga.ai.v2'

export function newProject(): BookProject {
  return {
    id: 'bk-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    createdAt: Date.now(),
    updatedAt: Date.now(),
    title: '',
    step: 1,
    subStep: 1,
    fieldId: '',
    customFieldLabel: '',
    niche: '',
    relation: null,
    experience: '',
    mixGlobal: true,
    topics: [],
    selectedTopicId: null,
    research: { youtube: true, papers: true, depth: 'normal', ownMaterial: '', done: false, report: null },
    interview: [],
    interviewSkipped: false,
    outlineConfirmed: false,
    chapters: [],
    writeMode: 'all',
    voiceSample: '',
    ownManuscript: '',
    tone: 'expert',
    polish: { readability: false, summaryBox: false, appliedAt: null },
    cover: { title: '', subtitle: '', author: '김종엽', style: 'crimson', tagline: '' },
    design: { size: 'b5', font: 'serif', margin: 'normal', accent: '#C8102E', lineHeight: 1.8, titlePage: true },
    detailPage: null,
    addons: null,
  }
}

export const defaultAi = (): AiSettings => ({
  provider: 'demo',
  geminiKey: '',
  geminiModel: 'gemini-2.5-flash',
  anthropicKey: '',
  anthropicModel: 'claude-sonnet-4-5',
  openaiKey: '',
  openaiModel: 'gpt-4o-mini',
})

function readProjects(): BookProject[] {
  try {
    const raw = localStorage.getItem(PKEY)
    if (!raw) return []
    const list = JSON.parse(raw)
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export function readAi(): AiSettings {
  try {
    const raw = localStorage.getItem(AKEY)
    if (!raw) return defaultAi()
    return { ...defaultAi(), ...JSON.parse(raw) }
  } catch {
    return defaultAi()
  }
}

interface Store {
  project: BookProject
  projects: BookProject[]
  ai: AiSettings
  setAi: (a: AiSettings) => void
  patch: (p: Partial<BookProject> | ((prev: BookProject) => Partial<BookProject>)) => void
  goStep: (step: number, subStep?: number) => void
  newBook: () => void
  openBook: (id: string) => void
  deleteBook: (id: string) => void
  toast: (msg: string) => void
  toastMsg: string | null
}

const Ctx = createContext<Store | null>(null)

export function StoreProvider({ children }: { children: ReactNode }) {
  const [project, setProject] = useState<BookProject>(() => {
    const list = readProjects()
    const cur = localStorage.getItem(CUR)
    return list.find((p) => p.id === cur) ?? list[0] ?? newProject()
  })
  const [projects, setProjects] = useState<BookProject[]>(() => {
    const list = readProjects()
    return list.length ? list : []
  })
  const [ai, setAiState] = useState<AiSettings>(() => readAi())
  const [toastMsg, setToastMsg] = useState<string | null>(null)

  useEffect(() => {
    const t = setTimeout(() => {
      setProjects((prev) => {
        const exists = prev.some((p) => p.id === project.id)
        const next = exists ? prev.map((p) => (p.id === project.id ? project : p)) : [project, ...prev]
        try {
          localStorage.setItem(PKEY, JSON.stringify(next))
          localStorage.setItem(CUR, project.id)
        } catch {
          /* 저장 공간 초과 시 조용히 넘어간다 */
        }
        return next
      })
    }, 400)
    return () => clearTimeout(t)
  }, [project])

  const patch = useCallback((p: Partial<BookProject> | ((prev: BookProject) => Partial<BookProject>)) => {
    setProject((prev) => {
      const delta = typeof p === 'function' ? p(prev) : p
      return { ...prev, ...delta, updatedAt: Date.now() }
    })
  }, [])

  const goStep = useCallback((step: number, subStep = 1) => {
    setProject((prev) => ({ ...prev, step, subStep, updatedAt: Date.now() }))
    requestAnimationFrame(() => window.scrollTo({ top: 0, behavior: 'smooth' }))
  }, [])

  const newBook = useCallback(() => {
    const p = newProject()
    setProject(p)
    setProjects((prev) => {
      const next = [p, ...prev]
      localStorage.setItem(PKEY, JSON.stringify(next))
      localStorage.setItem(CUR, p.id)
      return next
    })
  }, [])

  const openBook = useCallback((id: string) => {
    const found = readProjects().find((p) => p.id === id)
    if (found) {
      setProject(found)
      localStorage.setItem(CUR, id)
    }
  }, [])

  const deleteBook = useCallback((id: string) => {
    setProjects((prev) => {
      const next = prev.filter((p) => p.id !== id)
      localStorage.setItem(PKEY, JSON.stringify(next))
      return next
    })
  }, [])

  const setAi = useCallback((a: AiSettings) => {
    setAiState(a)
    localStorage.setItem(AKEY, JSON.stringify(a))
  }, [])

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3200)
  }, [])

  const value = useMemo(
    () => ({ project, projects, ai, setAi, patch, goStep, newBook, openBook, deleteBook, toast, toastMsg }),
    [project, projects, ai, setAi, patch, goStep, newBook, openBook, deleteBook, toast, toastMsg],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('StoreProvider missing')
  return ctx
}
