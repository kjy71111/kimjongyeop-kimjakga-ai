import { resolveFieldId } from './data/fields'
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { AiSettings, AuthorProfile, BookProject } from './types'
import { readAuthors, writeAuthors } from './lib/authors'

const PKEY = 'kimjakga.projects.v2'
const CUR = 'kimjakga.current.v2'
const AKEY = 'kimjakga.ai.v2'
/** '이번 세션만'을 고른 키는 sessionStorage에만 둔다(탭을 닫으면 사라짐). */
const SKEY = 'kimjakga.aikeys.session.v1'
const KEY_FIELDS = ['geminiKey', 'anthropicKey', 'openaiKey'] as const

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
    research: { youtube: true, papers: true, depth: 'normal', ownMaterial: '', attachments: [], done: false, report: null },
    interview: [],
    interviewSkipped: false,
    outlineConfirmed: false,
    chapters: [],
    writeMode: 'all',
    voiceSample: '',
    ownManuscript: '',
    manuscriptFiles: [],
    tone: 'expert',
    polish: { readability: false, summaryBox: false, appliedAt: null },
    cover: { title: '', subtitle: '', author: '김종엽', style: 'deep-navy', tagline: '' },
    design: { size: 'b5', font: 'serif', margin: 'normal', accent: '#9A7742', lineHeight: 1.8, titlePage: true, learnMore: true },
    detailPage: null,
    addons: null,
    authorId: null,
    authorOverride: {},
    topicCount: 18,
    bookScale: 'practical',
    targetChars: 5000,
  }
}

/** 예전 버전에 저장된 책에는 새 칸이 없다. 기본값을 채워 읽는다. */
export function normalizeProject(raw: Partial<BookProject>): BookProject {
  const base = newProject()
  const fieldId = raw.fieldId ? resolveFieldId(raw.fieldId) : base.fieldId
  const research = { ...base.research, ...(raw.research ?? {}) }
  // 예전 저장본에는 attachments가 없다
  if (!Array.isArray(research.attachments)) research.attachments = []
  return {
    ...base,
    ...raw,
    fieldId,
    research,
    manuscriptFiles: Array.isArray(raw.manuscriptFiles) ? raw.manuscriptFiles : [],
    authorOverride: raw.authorOverride ?? {},
    topicCount: raw.topicCount ?? 18,
    bookScale: raw.bookScale ?? 'practical',
    targetChars: raw.targetChars ?? 5000,
  } as BookProject
}

export const defaultAi = (): AiSettings => ({
  provider: 'demo',
  webTarget: 'claude',
  keyStorage: 'local',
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
    return Array.isArray(list) ? list.map(normalizeProject) : []
  } catch {
    return []
  }
}

export function readAi(): AiSettings {
  try {
    const raw = localStorage.getItem(AKEY)
    const a: AiSettings = raw ? { ...defaultAi(), ...JSON.parse(raw) } : defaultAi()
    if (a.keyStorage === 'session') {
      const sk = JSON.parse(sessionStorage.getItem(SKEY) || '{}')
      for (const k of KEY_FIELDS) a[k] = typeof sk[k] === 'string' ? sk[k] : ''
    }
    return a
  } catch {
    return defaultAi()
  }
}

/** 키 보관 방식에 따라 저장한다. session이면 localStorage에는 키를 빈 값으로 남긴다. */
function writeAi(a: AiSettings) {
  if (a.keyStorage === 'session') {
    const keys: Record<string, string> = {}
    for (const k of KEY_FIELDS) keys[k] = a[k]
    sessionStorage.setItem(SKEY, JSON.stringify(keys))
    const stripped = { ...a }
    for (const k of KEY_FIELDS) stripped[k] = ''
    localStorage.setItem(AKEY, JSON.stringify(stripped))
  } else {
    sessionStorage.removeItem(SKEY)
    localStorage.setItem(AKEY, JSON.stringify(a))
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
  authors: AuthorProfile[]
  saveAuthor: (a: AuthorProfile) => void
  deleteAuthor: (id: string) => void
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
  const [authors, setAuthors] = useState<AuthorProfile[]>(() => readAuthors())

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
    // 새 책은 가장 최근에 고친 저자 프로필을 이어 쓴다(책별 예외는 비어 있음)
    const latest = [...readAuthors()].sort((x, y) => y.updatedAt - x.updatedAt)[0]
    const p = { ...newProject(), authorId: latest?.id ?? null }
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
    writeAi(a)
  }, [])

  const saveAuthor = useCallback((a: AuthorProfile) => {
    setAuthors((prev) => {
      const item = { ...a, updatedAt: Date.now() }
      const next = prev.some((x) => x.id === a.id) ? prev.map((x) => (x.id === a.id ? item : x)) : [...prev, item]
      writeAuthors(next)
      return next
    })
  }, [])

  const deleteAuthor = useCallback((id: string) => {
    setAuthors((prev) => {
      const next = prev.filter((x) => x.id !== id)
      writeAuthors(next)
      return next
    })
  }, [])

  const toast = useCallback((msg: string) => {
    setToastMsg(msg)
    window.setTimeout(() => setToastMsg((cur) => (cur === msg ? null : cur)), 3200)
  }, [])

  const value = useMemo(
    () => ({ project, projects, ai, setAi, patch, goStep, newBook, openBook, deleteBook, toast, toastMsg, authors, saveAuthor, deleteAuthor }),
    [project, projects, ai, setAi, patch, goStep, newBook, openBook, deleteBook, toast, toastMsg, authors, saveAuthor, deleteAuthor],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

export function useStore(): Store {
  const ctx = useContext(Ctx)
  if (!ctx) throw new Error('StoreProvider missing')
  return ctx
}
