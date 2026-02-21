'use client'

import React, { useState, useEffect, useRef } from 'react'
import { callAIAgent } from '@/lib/aiAgent'
import {
  getScheduleLogs,
  pauseSchedule,
  resumeSchedule,
  triggerScheduleNow,
  cronToHuman,
  useScheduler,
} from '@/lib/scheduler'
import type { Schedule, ExecutionLog } from '@/lib/scheduler'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Badge } from '@/components/ui/badge'
import { Switch } from '@/components/ui/switch'
import { Label } from '@/components/ui/label'
import { ScrollArea } from '@/components/ui/scroll-area'
import { Separator } from '@/components/ui/separator'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import {
  FiHome,
  FiMessageCircle,
  FiSmile,
  FiBell,
  FiSettings,
  FiMenu,
  FiSend,
  FiHeart,
  FiStar,
  FiSun,
  FiMoon,
  FiClock,
  FiTrendingUp,
  FiTrendingDown,
  FiMinus,
  FiAlertCircle,
  FiCheckCircle,
  FiRefreshCw,
  FiPlay,
  FiPause,
  FiChevronLeft,
  FiActivity,
  FiTarget,
  FiZap,
  FiLoader,
  FiBookOpen,
  FiFrown,
  FiMeh,
  FiTrash2,
  FiInfo,
} from 'react-icons/fi'

// ─── Agent IDs ────────────────────────────────────────────────────────────────

const MINDSET_COACH_AGENT = '6999de82067ed23a02cf7e9c'
const MOOD_ANALYST_AGENT = '6999de821868c611d869807c'
const REMINDER_AGENT = '6999de82d8b0b100ee81f5e3'
const SCHEDULE_ID = '6999de97399dfadeac37f8cc'

// ─── Interfaces ───────────────────────────────────────────────────────────────

interface MoodEntry {
  id: string
  date: string
  moodLevel: number
  note: string
  tags: string[]
}

interface ReminderEntry {
  id: string
  date: string
  message: string
  affirmation: string
  type: string
  is_intervention: boolean
  intervention_prompt: string
}

interface CoachResponse {
  affirmation: string
  validation: string
  reframe: string
  strategy: string
  resource_suggestion: string
}

interface PatternAnalysis {
  overall_trend: string
  trend_summary: string
  patterns: Array<{ pattern: string; description: string }>
  triggers: Array<{ trigger: string; frequency: string; impact: string }>
  recommendations: Array<{ title: string; description: string; category: string }>
}

interface ChatMessage {
  id: string
  role: 'user' | 'coach'
  text: string
  coachData?: CoachResponse
  timestamp: string
}

interface AppSettings {
  morningEnabled: boolean
  middayEnabled: boolean
  eveningEnabled: boolean
  morningTime: string
  middayTime: string
  eveningTime: string
  focusAreas: string[]
  interventionSensitivity: string
}

// ─── Constants ────────────────────────────────────────────────────────────────

const STRUGGLE_TAGS = [
  'Work-Life Guilt',
  'Income Anxiety',
  'Burnout',
  'Imposter Syndrome',
  'Isolation',
  'Time Management',
]

const MOOD_LEVELS = [
  { level: 1, label: 'Struggling', color: 'bg-red-500', textColor: 'text-red-600', borderColor: 'border-red-400' },
  { level: 2, label: 'Low', color: 'bg-orange-400', textColor: 'text-orange-600', borderColor: 'border-orange-400' },
  { level: 3, label: 'Okay', color: 'bg-yellow-400', textColor: 'text-yellow-600', borderColor: 'border-yellow-400' },
  { level: 4, label: 'Good', color: 'bg-emerald-400', textColor: 'text-emerald-600', borderColor: 'border-emerald-400' },
  { level: 5, label: 'Great', color: 'bg-emerald-500', textColor: 'text-emerald-700', borderColor: 'border-emerald-500' },
]

const AGENTS_INFO = [
  { id: MINDSET_COACH_AGENT, name: 'Mindset Coach', purpose: 'Personalized coaching, affirmations, and reframing strategies' },
  { id: MOOD_ANALYST_AGENT, name: 'Mood Pattern Analyst', purpose: 'Detects emotional patterns, triggers, and trends' },
  { id: REMINDER_AGENT, name: 'Motivational Reminder', purpose: 'Context-aware motivational messages and interventions' },
]

const DEFAULT_SETTINGS: AppSettings = {
  morningEnabled: true,
  middayEnabled: false,
  eveningEnabled: true,
  morningTime: '08:00',
  middayTime: '12:00',
  eveningTime: '20:00',
  focusAreas: [],
  interventionSensitivity: 'medium',
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

function generateId(): string {
  return Math.random().toString(36).substring(2, 15) + Math.random().toString(36).substring(2, 15)
}

function getGreeting(): string {
  const h = new Date().getHours()
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

function formatTime(dateStr: string): string {
  try {
    const d = new Date(dateStr)
    return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  } catch {
    return dateStr
  }
}

function formatDateTime(dateStr: string): string {
  try {
    const d = new Date(dateStr)
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) + ' at ' + d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
  } catch {
    return dateStr
  }
}

function todayKey(): string {
  return new Date().toISOString().split('T')[0]
}

function parseAgentResponse(result: any): any {
  const data = result?.response?.result
  let parsed = data
  if (typeof data === 'string') {
    try { parsed = JSON.parse(data) } catch { parsed = data }
  }
  if (!parsed || (typeof parsed === 'object' && Object.keys(parsed).length === 0)) {
    if (result?.raw_response) {
      try { parsed = JSON.parse(result.raw_response) } catch { /* keep parsed */ }
    }
  }
  return parsed
}

function getMoodEntries(): MoodEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem('mindset_mood_entries')
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveMoodEntries(entries: MoodEntry[]) {
  if (typeof window === 'undefined') return
  localStorage.setItem('mindset_mood_entries', JSON.stringify(entries))
}

function getReminders(): ReminderEntry[] {
  if (typeof window === 'undefined') return []
  try {
    const raw = localStorage.getItem('mindset_reminders')
    if (!raw) return []
    const parsed = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

function saveReminders(reminders: ReminderEntry[]) {
  if (typeof window === 'undefined') return
  localStorage.setItem('mindset_reminders', JSON.stringify(reminders))
}

function getSettings(): AppSettings {
  if (typeof window === 'undefined') return DEFAULT_SETTINGS
  try {
    const raw = localStorage.getItem('mindset_settings')
    if (!raw) return DEFAULT_SETTINGS
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) }
  } catch {
    return DEFAULT_SETTINGS
  }
}

function saveSettings(s: AppSettings) {
  if (typeof window === 'undefined') return
  localStorage.setItem('mindset_settings', JSON.stringify(s))
}

function getDailyAffirmation(): any | null {
  if (typeof window === 'undefined') return null
  try {
    const raw = localStorage.getItem('mindset_daily_affirmation')
    if (!raw) return null
    const parsed = JSON.parse(raw)
    if (parsed?.date === todayKey()) return parsed.affirmation
    return null
  } catch {
    return null
  }
}

function saveDailyAffirmation(aff: any) {
  if (typeof window === 'undefined') return
  localStorage.setItem('mindset_daily_affirmation', JSON.stringify({ date: todayKey(), affirmation: aff }))
}

function needsIntervention(entries: MoodEntry[]): boolean {
  const recent = entries.slice(-5)
  if (recent.length < 3) return false
  const lowCount = recent.filter(e => e.moodLevel <= 2).length
  return lowCount >= 3
}

function getMoodStreak(entries: MoodEntry[]): MoodEntry[] {
  const last7Days: MoodEntry[] = []
  const now = new Date()
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now)
    d.setDate(d.getDate() - i)
    const key = d.toISOString().split('T')[0]
    const entry = entries.find(e => e.date?.startsWith(key))
    if (entry) {
      last7Days.push(entry)
    } else {
      last7Days.push({ id: '', date: key, moodLevel: 0, note: '', tags: [] })
    }
  }
  return last7Days
}

// ─── Markdown Renderer ───────────────────────────────────────────────────────

function formatInline(text: string) {
  const parts = text.split(/\*\*(.*?)\*\*/g)
  if (parts.length === 1) return text
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">{part}</strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  )
}

function renderMarkdown(text: string) {
  if (!text) return null
  return (
    <div className="space-y-2">
      {text.split('\n').map((line, i) => {
        if (line.startsWith('### '))
          return <h4 key={i} className="font-semibold text-sm mt-3 mb-1">{line.slice(4)}</h4>
        if (line.startsWith('## '))
          return <h3 key={i} className="font-semibold text-base mt-3 mb-1">{line.slice(3)}</h3>
        if (line.startsWith('# '))
          return <h2 key={i} className="font-bold text-lg mt-4 mb-2">{line.slice(2)}</h2>
        if (line.startsWith('- ') || line.startsWith('* '))
          return <li key={i} className="ml-4 list-disc text-sm">{formatInline(line.slice(2))}</li>
        if (/^\d+\.\s/.test(line))
          return <li key={i} className="ml-4 list-decimal text-sm">{formatInline(line.replace(/^\d+\.\s/, ''))}</li>
        if (!line.trim()) return <div key={i} className="h-1" />
        return <p key={i} className="text-sm leading-relaxed">{formatInline(line)}</p>
      })}
    </div>
  )
}

// ─── Sample Data ──────────────────────────────────────────────────────────────

function getSampleMoodEntries(): MoodEntry[] {
  const now = new Date()
  return [
    { id: 's1', date: new Date(now.getTime() - 6 * 86400000).toISOString(), moodLevel: 3, note: 'Feeling okay, lots of tasks to juggle today.', tags: ['Time Management'] },
    { id: 's2', date: new Date(now.getTime() - 5 * 86400000).toISOString(), moodLevel: 2, note: 'Worried about cash flow this month.', tags: ['Income Anxiety'] },
    { id: 's3', date: new Date(now.getTime() - 4 * 86400000).toISOString(), moodLevel: 4, note: 'Had a great client call today!', tags: [] },
    { id: 's4', date: new Date(now.getTime() - 3 * 86400000).toISOString(), moodLevel: 3, note: 'Missed my kid\'s game for a deadline.', tags: ['Work-Life Guilt'] },
    { id: 's5', date: new Date(now.getTime() - 2 * 86400000).toISOString(), moodLevel: 5, note: 'Everything clicked today. Feeling grateful.', tags: [] },
    { id: 's6', date: new Date(now.getTime() - 1 * 86400000).toISOString(), moodLevel: 4, note: 'Good momentum on my project.', tags: [] },
    { id: 's7', date: now.toISOString(), moodLevel: 4, note: 'Starting the day with a positive outlook.', tags: [] },
  ]
}

function getSampleReminders(): ReminderEntry[] {
  const now = new Date()
  return [
    { id: 'r1', date: new Date(now.getTime() - 2 * 86400000).toISOString(), message: 'You are building something meaningful. Every small step counts toward the bigger picture.', affirmation: 'I trust the process and my ability to grow.', type: 'morning_boost', is_intervention: false, intervention_prompt: '' },
    { id: 'r2', date: new Date(now.getTime() - 1 * 86400000).toISOString(), message: 'Take a moment to breathe. You have already accomplished so much today.', affirmation: 'I am enough, and my efforts matter.', type: 'midday_grounding', is_intervention: false, intervention_prompt: '' },
    { id: 'r3', date: now.toISOString(), message: 'A new day is a fresh canvas. Paint it with intention and kindness toward yourself.', affirmation: 'Today I choose progress over perfection.', type: 'morning_boost', is_intervention: false, intervention_prompt: '' },
  ]
}

function getSampleChatMessages(): ChatMessage[] {
  return [
    {
      id: 'sc1',
      role: 'user',
      text: 'I feel guilty for missing my daughter\'s recital because of a client deadline.',
      timestamp: new Date(Date.now() - 3600000).toISOString(),
    },
    {
      id: 'sc2',
      role: 'coach',
      text: '',
      coachData: {
        affirmation: 'You are a dedicated parent AND a dedicated professional. Both truths can coexist.',
        validation: 'The guilt you feel shows how deeply you care about being present for your daughter. That love is real and powerful.',
        reframe: 'Missing one event does not define your relationship. Your consistent love and effort are what matter most.',
        strategy: 'Schedule a special one-on-one activity with your daughter this weekend. Let her know she is a priority by creating a dedicated moment together.',
        resource_suggestion: 'Try the "Two-Minute Connection" practice: each evening, share two minutes of undivided attention with your child.',
      },
      timestamp: new Date(Date.now() - 3500000).toISOString(),
    },
  ]
}

// ─── ErrorBoundary ────────────────────────────────────────────────────────────

class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; error: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props)
    this.state = { hasError: false, error: '' }
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error: error.message }
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen flex items-center justify-center bg-background text-foreground">
          <div className="text-center p-8 max-w-md">
            <h2 className="text-xl font-semibold mb-2">Something went wrong</h2>
            <p className="text-muted-foreground mb-4 text-sm">{this.state.error}</p>
            <button
              onClick={() => this.setState({ hasError: false, error: '' })}
              className="px-4 py-2 bg-primary text-primary-foreground rounded-xl text-sm"
            >
              Try again
            </button>
          </div>
        </div>
      )
    }
    return this.props.children
  }
}

// ─── Mood Icon Component ──────────────────────────────────────────────────────

function MoodIcon({ level, size = 20 }: { level: number; size?: number }) {
  if (level === 1) return <FiFrown size={size} className="text-red-500" />
  if (level === 2) return <FiFrown size={size} className="text-orange-400" />
  if (level === 3) return <FiMeh size={size} className="text-yellow-500" />
  if (level === 4) return <FiSmile size={size} className="text-emerald-400" />
  if (level === 5) return <FiSmile size={size} className="text-emerald-500" />
  return <FiMinus size={size} className="text-gray-300" />
}

// ─── Coach Response Card ──────────────────────────────────────────────────────

function CoachResponseCard({ data }: { data: CoachResponse }) {
  const sections = [
    { key: 'validation', label: 'Understanding', icon: <FiHeart size={16} className="text-[hsl(346,77%,50%)]" />, content: data?.validation },
    { key: 'reframe', label: 'New Perspective', icon: <FiRefreshCw size={16} className="text-[hsl(330,65%,45%)]" />, content: data?.reframe },
    { key: 'affirmation', label: 'Affirmation', icon: <FiStar size={16} className="text-amber-500" />, content: data?.affirmation },
    { key: 'strategy', label: 'Action Step', icon: <FiTarget size={16} className="text-emerald-500" />, content: data?.strategy },
    { key: 'resource_suggestion', label: 'Resource', icon: <FiBookOpen size={16} className="text-blue-500" />, content: data?.resource_suggestion },
  ]

  return (
    <div className="space-y-3">
      {sections.map(s => {
        if (!s.content) return null
        return (
          <div key={s.key} className="p-3 rounded-xl bg-white/40 backdrop-blur-sm border border-white/20">
            <div className="flex items-center gap-2 mb-1.5">
              {s.icon}
              <span className="text-xs font-medium tracking-tight text-muted-foreground uppercase">{s.label}</span>
            </div>
            <div className="text-sm leading-relaxed text-foreground">{renderMarkdown(s.content)}</div>
          </div>
        )
      })}
    </div>
  )
}

// ─── Mood Streak Dots ─────────────────────────────────────────────────────────

function MoodStreakDots({ entries }: { entries: MoodEntry[] }) {
  const streak = getMoodStreak(entries)
  const dayLabels = ['S', 'M', 'T', 'W', 'T', 'F', 'S']

  return (
    <div className="flex items-center gap-2">
      {streak.map((entry, i) => {
        const d = new Date(entry.date)
        const dayLabel = dayLabels[d.getDay()] ?? '?'
        const ml = MOOD_LEVELS.find(m => m.level === entry.moodLevel)
        return (
          <div key={i} className="flex flex-col items-center gap-1">
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center ${entry.moodLevel > 0 ? (ml?.color ?? 'bg-gray-200') : 'bg-gray-200'}`}
              title={entry.moodLevel > 0 ? `${ml?.label ?? ''}: ${entry.note || 'No note'}` : 'No entry'}
            >
              {entry.moodLevel > 0 && <span className="text-[10px] text-white font-medium">{entry.moodLevel}</span>}
            </div>
            <span className="text-[10px] text-muted-foreground">{dayLabel}</span>
          </div>
        )
      })}
    </div>
  )
}

// ─── Dashboard Screen ─────────────────────────────────────────────────────────

function DashboardScreen({
  moodEntries,
  reminders,
  dailyAffirmation,
  loadingAffirmation,
  onNavigate,
  activeAgentId,
}: {
  moodEntries: MoodEntry[]
  reminders: ReminderEntry[]
  dailyAffirmation: any
  loadingAffirmation: boolean
  onNavigate: (screen: string) => void
  activeAgentId: string | null
}) {
  const showIntervention = needsIntervention(moodEntries)

  return (
    <div className="space-y-6">
      {/* Today's Affirmation */}
      <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md overflow-hidden">
        <div className="bg-gradient-to-r from-[hsl(346,77%,50%)] to-[hsl(330,65%,45%)] p-6 text-white">
          <div className="flex items-center gap-2 mb-3">
            <FiSun size={20} />
            <span className="text-sm font-medium tracking-tight uppercase opacity-90">Today's Affirmation</span>
          </div>
          {loadingAffirmation ? (
            <div className="space-y-2">
              <div className="h-5 bg-white/20 rounded animate-pulse w-3/4" />
              <div className="h-5 bg-white/20 rounded animate-pulse w-1/2" />
            </div>
          ) : dailyAffirmation ? (
            <div>
              <p className="text-lg font-serif leading-relaxed italic">
                &quot;{dailyAffirmation?.affirmation || dailyAffirmation?.message || 'Every day is a new beginning.'}&quot;
              </p>
              {dailyAffirmation?.message && dailyAffirmation?.affirmation && (
                <p className="mt-3 text-sm opacity-90 leading-relaxed">{dailyAffirmation.message}</p>
              )}
            </div>
          ) : (
            <p className="text-lg font-serif leading-relaxed italic">&quot;Every day is a new opportunity to grow.&quot;</p>
          )}
        </div>
      </Card>

      {/* Smart Intervention Banner */}
      {showIntervention && (
        <Card className="bg-gradient-to-r from-orange-50 to-rose-50 border-orange-200/50 rounded-xl shadow-md">
          <CardContent className="p-5">
            <div className="flex items-start gap-3">
              <div className="p-2 bg-orange-100 rounded-full mt-0.5">
                <FiAlertCircle size={20} className="text-orange-600" />
              </div>
              <div className="flex-1">
                <h3 className="font-semibold text-sm tracking-tight text-orange-900">We noticed you've been having a tough stretch</h3>
                <p className="text-sm text-orange-700 mt-1 leading-relaxed">
                  It is completely okay to go through difficult periods. Talking about it can help lighten the load.
                </p>
                <Button
                  onClick={() => onNavigate('coach')}
                  className="mt-3 bg-[hsl(346,77%,50%)] hover:bg-[hsl(346,77%,45%)] text-white rounded-xl text-sm"
                  size="sm"
                >
                  <FiMessageCircle size={14} className="mr-1.5" />
                  Talk to Coach
                </Button>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Mood Streak & Quick Actions */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Mood Streak */}
        <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium tracking-tight flex items-center gap-2">
              <FiActivity size={16} className="text-[hsl(346,77%,50%)]" />
              7-Day Mood Streak
            </CardTitle>
          </CardHeader>
          <CardContent>
            {moodEntries.length > 0 ? (
              <MoodStreakDots entries={moodEntries} />
            ) : (
              <p className="text-sm text-muted-foreground">No mood entries yet. Start tracking to see your streak!</p>
            )}
          </CardContent>
        </Card>

        {/* Quick Actions */}
        <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-medium tracking-tight flex items-center gap-2">
              <FiZap size={16} className="text-[hsl(330,65%,45%)]" />
              Quick Actions
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Button
              onClick={() => onNavigate('coach')}
              className="w-full justify-start bg-[hsl(350,25%,92%)] hover:bg-[hsl(350,25%,88%)] text-[hsl(350,30%,15%)] rounded-xl"
              variant="ghost"
            >
              <FiMessageCircle size={16} className="mr-2 text-[hsl(346,77%,50%)]" />
              Chat with Coach
            </Button>
            <Button
              onClick={() => onNavigate('mood')}
              className="w-full justify-start bg-[hsl(350,25%,92%)] hover:bg-[hsl(350,25%,88%)] text-[hsl(350,30%,15%)] rounded-xl"
              variant="ghost"
            >
              <FiSmile size={16} className="mr-2 text-emerald-500" />
              Log Today's Mood
            </Button>
            <Button
              onClick={() => onNavigate('mood')}
              className="w-full justify-start bg-[hsl(350,25%,92%)] hover:bg-[hsl(350,25%,88%)] text-[hsl(350,30%,15%)] rounded-xl"
              variant="ghost"
            >
              <FiTrendingUp size={16} className="mr-2 text-blue-500" />
              View Patterns
            </Button>
          </CardContent>
        </Card>
      </div>

      {/* Recent Reminders */}
      <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-medium tracking-tight flex items-center gap-2">
            <FiBell size={16} className="text-[hsl(346,77%,50%)]" />
            Recent Reminders
          </CardTitle>
        </CardHeader>
        <CardContent>
          {reminders.length > 0 ? (
            <div className="space-y-3">
              {reminders.slice(-3).reverse().map(r => (
                <div key={r.id} className="p-3 rounded-xl bg-white/40 border border-white/20">
                  <div className="flex items-center gap-2 mb-1">
                    <Badge variant="secondary" className="text-[10px] rounded-full px-2 py-0.5">{r.type || 'reminder'}</Badge>
                    <span className="text-[10px] text-muted-foreground">{formatDateTime(r.date)}</span>
                  </div>
                  <p className="text-sm leading-relaxed">{r.message || 'No message'}</p>
                  {r.affirmation && (
                    <p className="text-xs italic text-[hsl(330,65%,45%)] mt-1">&quot;{r.affirmation}&quot;</p>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-6">
              <FiBell size={28} className="mx-auto text-muted-foreground/40 mb-2" />
              <p className="text-sm text-muted-foreground">No reminders yet. Generate one from the Reminders screen!</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Agent Status */}
      <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-xs font-medium tracking-tight text-muted-foreground uppercase flex items-center gap-1.5">
            <FiInfo size={12} />
            Agents Powering This App
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-1.5">
            {AGENTS_INFO.map(a => (
              <div key={a.id} className="flex items-center gap-2 text-xs">
                <div className={`w-2 h-2 rounded-full ${activeAgentId === a.id ? 'bg-emerald-500 animate-pulse' : 'bg-gray-300'}`} />
                <span className="font-medium text-foreground">{a.name}</span>
                <span className="text-muted-foreground hidden sm:inline">- {a.purpose}</span>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ─── Coach Chat Screen ────────────────────────────────────────────────────────

function CoachChatScreen({
  messages,
  setMessages,
  setActiveAgentId,
}: {
  messages: ChatMessage[]
  setMessages: React.Dispatch<React.SetStateAction<ChatMessage[]>>
  setActiveAgentId: (id: string | null) => void
}) {
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [selectedTags, setSelectedTags] = useState<string[]>([])
  const scrollRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  const handleSend = async () => {
    const trimmed = input.trim()
    if (!trimmed || loading) return

    const tagContext = selectedTags.length > 0
      ? ` [Context: Currently dealing with ${selectedTags.join(', ')}]`
      : ''

    const userMsg: ChatMessage = {
      id: generateId(),
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    }
    setMessages(prev => [...prev, userMsg])
    setInput('')
    setError('')
    setLoading(true)
    setActiveAgentId(MINDSET_COACH_AGENT)

    try {
      const result = await callAIAgent(trimmed + tagContext, MINDSET_COACH_AGENT)
      if (result.success) {
        const parsed = parseAgentResponse(result)
        const coachMsg: ChatMessage = {
          id: generateId(),
          role: 'coach',
          text: '',
          coachData: {
            affirmation: parsed?.affirmation ?? '',
            validation: parsed?.validation ?? '',
            reframe: parsed?.reframe ?? '',
            strategy: parsed?.strategy ?? '',
            resource_suggestion: parsed?.resource_suggestion ?? '',
          },
          timestamp: new Date().toISOString(),
        }
        setMessages(prev => [...prev, coachMsg])
      } else {
        setError(result.error || 'Something went wrong. Take a deep breath, and let us try again.')
      }
    } catch {
      setError('Something went wrong. Take a deep breath, and let us try again.')
    } finally {
      setLoading(false)
      setActiveAgentId(null)
    }
  }

  const toggleTag = (tag: string) => {
    setSelectedTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag])
  }

  return (
    <div className="flex flex-col h-[calc(100vh-120px)]">
      {/* Chat Messages */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto space-y-4 pr-2 pb-4">
        {messages.length === 0 && !loading && (
          <div className="text-center py-16">
            <div className="w-16 h-16 rounded-full bg-gradient-to-br from-[hsl(346,77%,50%)] to-[hsl(330,65%,45%)] flex items-center justify-center mx-auto mb-4">
              <FiHeart size={28} className="text-white" />
            </div>
            <h3 className="font-serif text-lg font-semibold tracking-tight mb-2">Your Mindset Coach</h3>
            <p className="text-sm text-muted-foreground max-w-md mx-auto leading-relaxed">
              Share what is on your mind. I am here to listen, validate your feelings, and help you find a more positive perspective.
            </p>
          </div>
        )}

        {messages.map(msg => (
          <div key={msg.id} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
            <div className={`max-w-[85%] ${msg.role === 'user' ? 'order-1' : ''}`}>
              {msg.role === 'user' ? (
                <div className="bg-[hsl(346,77%,50%)] text-white rounded-2xl rounded-br-md px-4 py-3 shadow-sm">
                  <p className="text-sm leading-relaxed">{msg.text}</p>
                  <p className="text-[10px] opacity-70 mt-1 text-right">{formatTime(msg.timestamp)}</p>
                </div>
              ) : (
                <div className="bg-white/80 backdrop-blur-sm border border-[hsl(350,25%,88%)] rounded-2xl rounded-bl-md px-4 py-3 shadow-sm">
                  <div className="flex items-center gap-1.5 mb-2">
                    <FiHeart size={12} className="text-[hsl(346,77%,50%)]" />
                    <span className="text-[10px] font-medium text-muted-foreground uppercase tracking-tight">Mindset Coach</span>
                  </div>
                  {msg.coachData ? (
                    <CoachResponseCard data={msg.coachData} />
                  ) : (
                    <p className="text-sm leading-relaxed">{msg.text}</p>
                  )}
                  <p className="text-[10px] text-muted-foreground mt-2">{formatTime(msg.timestamp)}</p>
                </div>
              )}
            </div>
          </div>
        ))}

        {loading && (
          <div className="flex justify-start">
            <div className="bg-white/80 backdrop-blur-sm border border-[hsl(350,25%,88%)] rounded-2xl px-4 py-3 shadow-sm">
              <div className="flex items-center gap-2">
                <FiLoader size={14} className="animate-spin text-[hsl(346,77%,50%)]" />
                <span className="text-sm text-muted-foreground">Your coach is thinking...</span>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="flex justify-center">
            <div className="bg-red-50 border border-red-200/50 rounded-xl px-4 py-3 text-center max-w-md">
              <p className="text-sm text-red-700">{error}</p>
              <Button
                onClick={() => setError('')}
                variant="ghost"
                size="sm"
                className="mt-2 text-red-600 hover:text-red-700 text-xs"
              >
                Dismiss
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* Struggle Tag Chips */}
      <div className="flex flex-wrap gap-1.5 pb-3 pt-2">
        {STRUGGLE_TAGS.map(tag => (
          <button
            key={tag}
            onClick={() => toggleTag(tag)}
            className={`px-3 py-1 rounded-full text-xs font-medium transition-all duration-200 border ${selectedTags.includes(tag) ? 'bg-[hsl(346,77%,50%)] text-white border-[hsl(346,77%,50%)]' : 'bg-white/60 text-[hsl(350,30%,15%)] border-[hsl(350,25%,88%)] hover:bg-[hsl(350,25%,92%)]'}`}
          >
            {tag}
          </button>
        ))}
      </div>

      {/* Input Bar */}
      <div className="flex gap-2 items-end">
        <Textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="What's on your mind today?"
          className="flex-1 min-h-[44px] max-h-[120px] resize-none rounded-xl bg-white/80 border-[hsl(350,25%,88%)] focus:border-[hsl(346,77%,50%)] text-sm"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              handleSend()
            }
          }}
        />
        <Button
          onClick={handleSend}
          disabled={!input.trim() || loading}
          className="bg-[hsl(346,77%,50%)] hover:bg-[hsl(346,77%,45%)] text-white rounded-xl h-11 w-11 p-0 flex-shrink-0"
        >
          <FiSend size={18} />
        </Button>
      </div>
    </div>
  )
}

// ─── Mood Tracker Screen ──────────────────────────────────────────────────────

function MoodTrackerScreen({
  moodEntries,
  setMoodEntries,
  setActiveAgentId,
}: {
  moodEntries: MoodEntry[]
  setMoodEntries: React.Dispatch<React.SetStateAction<MoodEntry[]>>
  setActiveAgentId: (id: string | null) => void
}) {
  const [selectedMood, setSelectedMood] = useState(0)
  const [moodNote, setMoodNote] = useState('')
  const [moodTags, setMoodTags] = useState<string[]>([])
  const [saveStatus, setSaveStatus] = useState('')
  const [analysisLoading, setAnalysisLoading] = useState(false)
  const [analysis, setAnalysis] = useState<PatternAnalysis | null>(null)
  const [analysisError, setAnalysisError] = useState('')
  const [activeTab, setActiveTab] = useState('log')

  const handleSaveMood = () => {
    if (selectedMood === 0) return
    const entry: MoodEntry = {
      id: generateId(),
      date: new Date().toISOString(),
      moodLevel: selectedMood,
      note: moodNote,
      tags: moodTags,
    }
    const updated = [...moodEntries, entry]
    setMoodEntries(updated)
    saveMoodEntries(updated)
    setSelectedMood(0)
    setMoodNote('')
    setMoodTags([])
    setSaveStatus('Mood logged successfully!')
    setTimeout(() => setSaveStatus(''), 3000)
  }

  const handleDeleteEntry = (id: string) => {
    const updated = moodEntries.filter(e => e.id !== id)
    setMoodEntries(updated)
    saveMoodEntries(updated)
  }

  const handleAnalyze = async () => {
    if (moodEntries.length === 0) {
      setAnalysisError('You need at least a few mood entries before analysis can be performed.')
      return
    }
    setAnalysisLoading(true)
    setAnalysisError('')
    setActiveAgentId(MOOD_ANALYST_AGENT)

    try {
      const moodDataStr = JSON.stringify(moodEntries.map(e => ({
        date: e.date,
        mood_level: e.moodLevel,
        note: e.note,
        tags: e.tags,
      })))
      const result = await callAIAgent(`Analyze my mood history: ${moodDataStr}`, MOOD_ANALYST_AGENT)
      if (result.success) {
        const parsed = parseAgentResponse(result)
        setAnalysis({
          overall_trend: parsed?.overall_trend ?? '',
          trend_summary: parsed?.trend_summary ?? '',
          patterns: Array.isArray(parsed?.patterns) ? parsed.patterns : [],
          triggers: Array.isArray(parsed?.triggers) ? parsed.triggers : [],
          recommendations: Array.isArray(parsed?.recommendations) ? parsed.recommendations : [],
        })
      } else {
        setAnalysisError(result.error || 'Could not analyze mood data. Please try again.')
      }
    } catch {
      setAnalysisError('Something went wrong with the analysis. Please try again.')
    } finally {
      setAnalysisLoading(false)
      setActiveAgentId(null)
    }
  }

  const toggleMoodTag = (tag: string) => {
    setMoodTags(prev => prev.includes(tag) ? prev.filter(t => t !== tag) : [...prev, tag])
  }

  // Calendar heatmap for current month
  const renderCalendarHeatmap = () => {
    const now = new Date()
    const year = now.getFullYear()
    const month = now.getMonth()
    const firstDay = new Date(year, month, 1).getDay()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const monthName = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })

    const getMoodForDay = (day: number) => {
      const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      return moodEntries.find(e => e.date?.startsWith(dateStr))
    }

    const getMoodColor = (level: number) => {
      switch (level) {
        case 1: return 'bg-red-400'
        case 2: return 'bg-orange-300'
        case 3: return 'bg-yellow-300'
        case 4: return 'bg-emerald-300'
        case 5: return 'bg-emerald-400'
        default: return 'bg-gray-100'
      }
    }

    return (
      <div>
        <p className="text-sm font-medium mb-3 tracking-tight">{monthName}</p>
        <div className="grid grid-cols-7 gap-1 text-center">
          {['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => (
            <div key={i} className="text-[10px] text-muted-foreground font-medium py-1">{d}</div>
          ))}
          {Array.from({ length: firstDay }).map((_, i) => (
            <div key={`e-${i}`} className="w-full aspect-square" />
          ))}
          {Array.from({ length: daysInMonth }).map((_, i) => {
            const day = i + 1
            const entry = getMoodForDay(day)
            return (
              <div
                key={day}
                className={`w-full aspect-square rounded-md flex items-center justify-center text-[10px] ${entry ? getMoodColor(entry.moodLevel) + ' text-white font-medium' : 'bg-gray-100/50 text-muted-foreground'}`}
                title={entry ? `${MOOD_LEVELS.find(m => m.level === entry.moodLevel)?.label ?? ''}: ${entry.note || 'No note'}` : `Day ${day}`}
              >
                {day}
              </div>
            )
          })}
        </div>
        <div className="flex items-center gap-2 mt-3 justify-center">
          <span className="text-[10px] text-muted-foreground">Struggling</span>
          {[1, 2, 3, 4, 5].map(l => (
            <div key={l} className={`w-4 h-4 rounded-sm ${getMoodColor(l)}`} />
          ))}
          <span className="text-[10px] text-muted-foreground">Great</span>
        </div>
      </div>
    )
  }

  const trendIcon = analysis?.overall_trend === 'improving'
    ? <FiTrendingUp className="text-emerald-500" />
    : analysis?.overall_trend === 'declining'
    ? <FiTrendingDown className="text-red-500" />
    : <FiMinus className="text-yellow-500" />

  return (
    <div className="space-y-6">
      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList className="bg-white/60 border border-white/20 rounded-xl">
          <TabsTrigger value="log" className="rounded-lg text-sm">Log Mood</TabsTrigger>
          <TabsTrigger value="history" className="rounded-lg text-sm">History</TabsTrigger>
          <TabsTrigger value="calendar" className="rounded-lg text-sm">Calendar</TabsTrigger>
          <TabsTrigger value="analysis" className="rounded-lg text-sm">Analysis</TabsTrigger>
        </TabsList>

        {/* Log Mood */}
        <TabsContent value="log" className="mt-4">
          <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
            <CardHeader>
              <CardTitle className="text-base font-medium tracking-tight">How are you feeling right now?</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5">
              {/* Mood Level Selector */}
              <div className="flex justify-center gap-3">
                {MOOD_LEVELS.map(m => (
                  <button
                    key={m.level}
                    onClick={() => setSelectedMood(m.level)}
                    className={`flex flex-col items-center gap-1.5 p-3 rounded-xl transition-all duration-200 border-2 ${selectedMood === m.level ? m.borderColor + ' bg-white shadow-md scale-105' : 'border-transparent hover:bg-white/50'}`}
                  >
                    <MoodIcon level={m.level} size={28} />
                    <span className={`text-[11px] font-medium ${selectedMood === m.level ? m.textColor : 'text-muted-foreground'}`}>
                      {m.label}
                    </span>
                  </button>
                ))}
              </div>

              {/* Note */}
              <div>
                <Label className="text-sm font-medium mb-1.5 block">Add a note (optional)</Label>
                <Textarea
                  value={moodNote}
                  onChange={(e) => setMoodNote(e.target.value)}
                  placeholder="What's happening? How are you feeling?"
                  className="rounded-xl bg-white/80 border-[hsl(350,25%,88%)] text-sm resize-none"
                  rows={3}
                />
              </div>

              {/* Struggle Tags */}
              <div>
                <Label className="text-sm font-medium mb-2 block">Struggle areas (optional)</Label>
                <div className="flex flex-wrap gap-1.5">
                  {STRUGGLE_TAGS.map(tag => (
                    <button
                      key={tag}
                      onClick={() => toggleMoodTag(tag)}
                      className={`px-3 py-1 rounded-full text-xs font-medium transition-all duration-200 border ${moodTags.includes(tag) ? 'bg-[hsl(346,77%,50%)] text-white border-[hsl(346,77%,50%)]' : 'bg-white/60 text-[hsl(350,30%,15%)] border-[hsl(350,25%,88%)] hover:bg-[hsl(350,25%,92%)]'}`}
                    >
                      {tag}
                    </button>
                  ))}
                </div>
              </div>

              {/* Save */}
              <Button
                onClick={handleSaveMood}
                disabled={selectedMood === 0}
                className="w-full bg-[hsl(346,77%,50%)] hover:bg-[hsl(346,77%,45%)] text-white rounded-xl"
              >
                Save Mood Entry
              </Button>

              {saveStatus && (
                <div className="flex items-center gap-2 text-sm text-emerald-600 bg-emerald-50 rounded-xl px-4 py-2">
                  <FiCheckCircle size={16} />
                  {saveStatus}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* History */}
        <TabsContent value="history" className="mt-4">
          <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
            <CardHeader>
              <CardTitle className="text-base font-medium tracking-tight">Mood History</CardTitle>
            </CardHeader>
            <CardContent>
              {moodEntries.length > 0 ? (
                <ScrollArea className="h-[400px] pr-4">
                  <div className="space-y-3">
                    {[...moodEntries].reverse().map(entry => {
                      const ml = MOOD_LEVELS.find(m => m.level === entry.moodLevel)
                      return (
                        <div key={entry.id} className="p-3 rounded-xl bg-white/50 border border-white/20 flex items-start gap-3">
                          <div className={`w-10 h-10 rounded-full ${ml?.color ?? 'bg-gray-200'} flex items-center justify-center flex-shrink-0`}>
                            <span className="text-white text-sm font-semibold">{entry.moodLevel}</span>
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 mb-1">
                              <span className="text-sm font-medium">{ml?.label ?? 'Unknown'}</span>
                              <span className="text-[10px] text-muted-foreground">{formatDateTime(entry.date)}</span>
                            </div>
                            {entry.note && <p className="text-sm text-muted-foreground leading-relaxed">{entry.note}</p>}
                            {Array.isArray(entry.tags) && entry.tags.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-1.5">
                                {entry.tags.map(tag => (
                                  <Badge key={tag} variant="secondary" className="text-[10px] rounded-full px-2 py-0">{tag}</Badge>
                                ))}
                              </div>
                            )}
                          </div>
                          <button onClick={() => handleDeleteEntry(entry.id)} className="text-muted-foreground/40 hover:text-red-500 transition-colors p-1">
                            <FiTrash2 size={14} />
                          </button>
                        </div>
                      )
                    })}
                  </div>
                </ScrollArea>
              ) : (
                <div className="text-center py-10">
                  <FiSmile size={32} className="mx-auto text-muted-foreground/30 mb-3" />
                  <p className="text-sm text-muted-foreground">No mood entries yet. Start logging your moods to build a history!</p>
                  <Button
                    onClick={() => setActiveTab('log')}
                    className="mt-3 bg-[hsl(350,25%,92%)] hover:bg-[hsl(350,25%,88%)] text-[hsl(350,30%,15%)] rounded-xl"
                    variant="ghost"
                    size="sm"
                  >
                    Log Your First Mood
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Calendar */}
        <TabsContent value="calendar" className="mt-4">
          <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
            <CardHeader>
              <CardTitle className="text-base font-medium tracking-tight">Mood Calendar</CardTitle>
            </CardHeader>
            <CardContent>
              {renderCalendarHeatmap()}
            </CardContent>
          </Card>
        </TabsContent>

        {/* Analysis */}
        <TabsContent value="analysis" className="mt-4 space-y-4">
          <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
            <CardContent className="p-6 text-center">
              <FiTrendingUp size={32} className="mx-auto text-[hsl(346,77%,50%)] mb-3" />
              <h3 className="font-medium text-base mb-2 tracking-tight">Pattern Analysis</h3>
              <p className="text-sm text-muted-foreground mb-4 leading-relaxed">
                Analyze your mood entries to discover patterns, triggers, and personalized recommendations.
              </p>
              <Button
                onClick={handleAnalyze}
                disabled={analysisLoading || moodEntries.length === 0}
                className="bg-[hsl(346,77%,50%)] hover:bg-[hsl(346,77%,45%)] text-white rounded-xl"
              >
                {analysisLoading ? (
                  <span className="flex items-center gap-2">
                    <FiLoader size={14} className="animate-spin" />
                    Analyzing...
                  </span>
                ) : (
                  <span className="flex items-center gap-2">
                    <FiActivity size={14} />
                    Analyze My Patterns
                  </span>
                )}
              </Button>
              {moodEntries.length === 0 && (
                <p className="text-xs text-muted-foreground mt-2">Log some mood entries first to enable analysis.</p>
              )}
            </CardContent>
          </Card>

          {analysisError && (
            <div className="bg-red-50 border border-red-200/50 rounded-xl px-4 py-3 text-sm text-red-700">
              {analysisError}
            </div>
          )}

          {analysis && (
            <div className="space-y-4">
              {/* Trend Summary */}
              <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
                <CardContent className="p-5">
                  <div className="flex items-center gap-3 mb-3">
                    {trendIcon}
                    <div>
                      <Badge variant="secondary" className="rounded-full text-xs capitalize">{analysis.overall_trend || 'N/A'}</Badge>
                    </div>
                  </div>
                  {analysis.trend_summary && (
                    <div className="text-sm leading-relaxed">{renderMarkdown(analysis.trend_summary)}</div>
                  )}
                </CardContent>
              </Card>

              {/* Patterns */}
              {Array.isArray(analysis.patterns) && analysis.patterns.length > 0 && (
                <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium tracking-tight">Patterns Detected</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {analysis.patterns.map((p, i) => (
                      <div key={i} className="p-3 rounded-xl bg-white/40 border border-white/20">
                        <p className="text-sm font-medium mb-1">{p?.pattern ?? ''}</p>
                        <p className="text-xs text-muted-foreground leading-relaxed">{p?.description ?? ''}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {/* Triggers */}
              {Array.isArray(analysis.triggers) && analysis.triggers.length > 0 && (
                <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium tracking-tight">Triggers Identified</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {analysis.triggers.map((t, i) => (
                      <div key={i} className="p-3 rounded-xl bg-white/40 border border-white/20">
                        <div className="flex items-center justify-between mb-1">
                          <span className="text-sm font-medium">{t?.trigger ?? ''}</span>
                          <Badge variant="outline" className="text-[10px] rounded-full">{t?.frequency ?? ''}</Badge>
                        </div>
                        <p className="text-xs text-muted-foreground">{t?.impact ?? ''}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {/* Recommendations */}
              {Array.isArray(analysis.recommendations) && analysis.recommendations.length > 0 && (
                <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
                  <CardHeader className="pb-2">
                    <CardTitle className="text-sm font-medium tracking-tight">Recommendations</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {analysis.recommendations.map((r, i) => (
                      <div key={i} className="p-3 rounded-xl bg-white/40 border border-white/20">
                        <div className="flex items-center gap-2 mb-1">
                          <FiTarget size={14} className="text-[hsl(346,77%,50%)]" />
                          <span className="text-sm font-medium">{r?.title ?? ''}</span>
                          {r?.category && <Badge variant="secondary" className="text-[10px] rounded-full">{r.category}</Badge>}
                        </div>
                        <p className="text-xs text-muted-foreground leading-relaxed">{r?.description ?? ''}</p>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  )
}

// ─── Reminders Screen ─────────────────────────────────────────────────────────

function RemindersScreen({
  reminders,
  setReminders,
  setActiveAgentId,
  onNavigate,
}: {
  reminders: ReminderEntry[]
  setReminders: React.Dispatch<React.SetStateAction<ReminderEntry[]>>
  setActiveAgentId: (id: string | null) => void
  onNavigate: (screen: string) => void
}) {
  const { schedules, loading: schedLoading, error: schedError, fetchSchedules, toggleSchedule, trigger } = useScheduler()
  const [logs, setLogs] = useState<ExecutionLog[]>([])
  const [logsLoading, setLogsLoading] = useState(false)
  const [genLoading, setGenLoading] = useState(false)
  const [genError, setGenError] = useState('')
  const [genSuccess, setGenSuccess] = useState('')
  const [schedActionLoading, setSchedActionLoading] = useState(false)
  const [schedActionMsg, setSchedActionMsg] = useState('')

  useEffect(() => {
    fetchSchedules()
    loadLogs()
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadLogs = async () => {
    setLogsLoading(true)
    try {
      const result = await getScheduleLogs(SCHEDULE_ID, { limit: 10 })
      if (result.success) {
        setLogs(Array.isArray(result.executions) ? result.executions : [])
      }
    } catch { /* silent */ }
    setLogsLoading(false)
  }

  const handleGenerate = async () => {
    setGenLoading(true)
    setGenError('')
    setGenSuccess('')
    setActiveAgentId(REMINDER_AGENT)

    try {
      const result = await callAIAgent('Generate a motivational reminder for me right now.', REMINDER_AGENT)
      if (result.success) {
        const parsed = parseAgentResponse(result)
        const newReminder: ReminderEntry = {
          id: generateId(),
          date: new Date().toISOString(),
          message: parsed?.message ?? '',
          affirmation: parsed?.affirmation ?? '',
          type: parsed?.type ?? 'morning_boost',
          is_intervention: parsed?.is_intervention ?? false,
          intervention_prompt: parsed?.intervention_prompt ?? '',
        }
        const updated = [...reminders, newReminder]
        setReminders(updated)
        saveReminders(updated)
        setGenSuccess('New reminder generated!')
        setTimeout(() => setGenSuccess(''), 3000)
      } else {
        setGenError(result.error || 'Could not generate reminder. Please try again.')
      }
    } catch {
      setGenError('Something went wrong. Take a deep breath, and let us try again.')
    } finally {
      setGenLoading(false)
      setActiveAgentId(null)
    }
  }

  const handleToggleSchedule = async (schedule: Schedule) => {
    setSchedActionLoading(true)
    setSchedActionMsg('')
    try {
      if (schedule.is_active) {
        await pauseSchedule(schedule.id)
      } else {
        await resumeSchedule(schedule.id)
      }
      await fetchSchedules()
      setSchedActionMsg(schedule.is_active ? 'Schedule paused' : 'Schedule resumed')
      setTimeout(() => setSchedActionMsg(''), 3000)
    } catch {
      setSchedActionMsg('Failed to update schedule')
    }
    setSchedActionLoading(false)
  }

  const handleTriggerNow = async (scheduleId: string) => {
    setSchedActionLoading(true)
    setSchedActionMsg('')
    try {
      const result = await triggerScheduleNow(scheduleId)
      if (result.success) {
        setSchedActionMsg('Schedule triggered! Reminder will be generated shortly.')
      } else {
        setSchedActionMsg('Could not trigger schedule. Please try again.')
      }
      setTimeout(() => setSchedActionMsg(''), 4000)
    } catch {
      setSchedActionMsg('Failed to trigger schedule.')
    }
    setSchedActionLoading(false)
  }

  const handleDeleteReminder = (id: string) => {
    const updated = reminders.filter(r => r.id !== id)
    setReminders(updated)
    saveReminders(updated)
  }

  const currentSchedule = schedules.find(s => s.id === SCHEDULE_ID) ?? schedules[0]

  return (
    <div className="space-y-6">
      {/* Schedule Management */}
      <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
        <CardHeader>
          <CardTitle className="text-base font-medium tracking-tight flex items-center gap-2">
            <FiClock size={18} className="text-[hsl(346,77%,50%)]" />
            Reminder Schedule
          </CardTitle>
        </CardHeader>
        <CardContent>
          {schedLoading ? (
            <div className="space-y-3">
              <div className="h-4 bg-muted rounded animate-pulse w-3/4" />
              <div className="h-4 bg-muted rounded animate-pulse w-1/2" />
            </div>
          ) : currentSchedule ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant={currentSchedule.is_active ? 'default' : 'secondary'} className="rounded-full">
                  {currentSchedule.is_active ? 'Active' : 'Paused'}
                </Badge>
                <span className="text-sm text-muted-foreground">
                  {cronToHuman(currentSchedule.cron_expression)} ({currentSchedule.timezone || 'UTC'})
                </span>
              </div>
              {currentSchedule.next_run_time && (
                <p className="text-xs text-muted-foreground">
                  Next run: {formatDateTime(currentSchedule.next_run_time)}
                </p>
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  onClick={() => handleToggleSchedule(currentSchedule)}
                  disabled={schedActionLoading}
                  variant="outline"
                  size="sm"
                  className="rounded-xl text-sm"
                >
                  {schedActionLoading ? (
                    <FiLoader size={14} className="animate-spin mr-1.5" />
                  ) : currentSchedule.is_active ? (
                    <FiPause size={14} className="mr-1.5" />
                  ) : (
                    <FiPlay size={14} className="mr-1.5" />
                  )}
                  {currentSchedule.is_active ? 'Pause Schedule' : 'Resume Schedule'}
                </Button>
                <Button
                  onClick={() => handleTriggerNow(currentSchedule.id)}
                  disabled={schedActionLoading}
                  variant="outline"
                  size="sm"
                  className="rounded-xl text-sm"
                >
                  <FiPlay size={14} className="mr-1.5" />
                  Run Now
                </Button>
              </div>
              {schedActionMsg && (
                <div className="flex items-center gap-2 text-sm text-emerald-600 bg-emerald-50 rounded-xl px-3 py-2">
                  <FiCheckCircle size={14} />
                  {schedActionMsg}
                </div>
              )}
            </div>
          ) : (
            <div className="text-center py-4">
              <p className="text-sm text-muted-foreground">No schedule found. Daily reminders at 8:00 AM ET are configured.</p>
            </div>
          )}
          {schedError && (
            <p className="text-sm text-red-600 mt-2">{schedError}</p>
          )}
        </CardContent>
      </Card>

      {/* Generate New Reminder */}
      <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
        <CardContent className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-medium text-sm tracking-tight mb-1">Need a boost right now?</h3>
              <p className="text-xs text-muted-foreground">Generate a fresh motivational reminder instantly.</p>
            </div>
            <Button
              onClick={handleGenerate}
              disabled={genLoading}
              className="bg-[hsl(346,77%,50%)] hover:bg-[hsl(346,77%,45%)] text-white rounded-xl"
              size="sm"
            >
              {genLoading ? (
                <FiLoader size={14} className="animate-spin" />
              ) : (
                <span className="flex items-center gap-1.5">
                  <FiStar size={14} />
                  Generate
                </span>
              )}
            </Button>
          </div>
          {genSuccess && (
            <div className="flex items-center gap-2 text-sm text-emerald-600 bg-emerald-50 rounded-xl px-3 py-2 mt-3">
              <FiCheckCircle size={14} />
              {genSuccess}
            </div>
          )}
          {genError && (
            <div className="text-sm text-red-600 mt-3">{genError}</div>
          )}
        </CardContent>
      </Card>

      {/* Reminder Feed */}
      <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
        <CardHeader className="pb-2">
          <CardTitle className="text-base font-medium tracking-tight">Reminder Feed</CardTitle>
        </CardHeader>
        <CardContent>
          {reminders.length > 0 ? (
            <ScrollArea className="h-[300px] pr-2">
              <div className="space-y-3">
                {[...reminders].reverse().map(r => (
                  <div
                    key={r.id}
                    className={`p-4 rounded-xl border ${r.is_intervention ? 'bg-orange-50/80 border-orange-200/50' : 'bg-white/50 border-white/20'}`}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <Badge variant={r.is_intervention ? 'destructive' : 'secondary'} className="text-[10px] rounded-full px-2 py-0.5">
                          {r.type || 'reminder'}
                        </Badge>
                        <span className="text-[10px] text-muted-foreground">{formatDateTime(r.date)}</span>
                      </div>
                      <button onClick={() => handleDeleteReminder(r.id)} className="text-muted-foreground/40 hover:text-red-500 transition-colors p-1">
                        <FiTrash2 size={12} />
                      </button>
                    </div>
                    {r.message && <p className="text-sm leading-relaxed mb-2">{r.message}</p>}
                    {r.affirmation && (
                      <p className="text-xs italic text-[hsl(330,65%,45%)] leading-relaxed">&quot;{r.affirmation}&quot;</p>
                    )}
                    {r.is_intervention && r.intervention_prompt && (
                      <div className="mt-3">
                        <p className="text-xs text-orange-700 mb-2">{r.intervention_prompt}</p>
                        <Button
                          onClick={() => onNavigate('coach')}
                          size="sm"
                          className="bg-[hsl(346,77%,50%)] hover:bg-[hsl(346,77%,45%)] text-white rounded-xl text-xs"
                        >
                          <FiMessageCircle size={12} className="mr-1" />
                          Chat Now
                        </Button>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </ScrollArea>
          ) : (
            <div className="text-center py-8">
              <FiBell size={28} className="mx-auto text-muted-foreground/30 mb-2" />
              <p className="text-sm text-muted-foreground">No reminders yet. Generate your first one above!</p>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Run History */}
      <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-medium tracking-tight">Execution History</CardTitle>
            <Button onClick={loadLogs} variant="ghost" size="sm" className="text-xs" disabled={logsLoading}>
              <FiRefreshCw size={12} className={`mr-1 ${logsLoading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          {logsLoading ? (
            <div className="space-y-2">
              {[1, 2, 3].map(i => (
                <div key={i} className="h-10 bg-muted rounded-lg animate-pulse" />
              ))}
            </div>
          ) : logs.length > 0 ? (
            <div className="space-y-2">
              {logs.slice(0, 5).map(log => (
                <div key={log.id} className="flex items-center justify-between p-2.5 rounded-lg bg-white/40 border border-white/20">
                  <div className="flex items-center gap-2">
                    {log.success ? (
                      <FiCheckCircle size={14} className="text-emerald-500" />
                    ) : (
                      <FiAlertCircle size={14} className="text-red-500" />
                    )}
                    <span className="text-xs text-muted-foreground">{formatDateTime(log.executed_at)}</span>
                  </div>
                  <Badge variant={log.success ? 'secondary' : 'destructive'} className="text-[10px] rounded-full">
                    {log.success ? 'Success' : 'Failed'}
                  </Badge>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-sm text-muted-foreground text-center py-4">No execution logs yet.</p>
          )}
        </CardContent>
      </Card>
    </div>
  )
}

// ─── Settings Screen ──────────────────────────────────────────────────────────

function SettingsScreen() {
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS)
  const [saveMsg, setSaveMsg] = useState('')

  useEffect(() => {
    setSettings(getSettings())
  }, [])

  const updateSetting = (key: string, value: any) => {
    setSettings(prev => {
      const updated = { ...prev, [key]: value }
      saveSettings(updated)
      return updated
    })
  }

  const toggleFocusArea = (area: string) => {
    setSettings(prev => {
      const currentAreas = Array.isArray(prev.focusAreas) ? prev.focusAreas : []
      const newAreas = currentAreas.includes(area)
        ? currentAreas.filter(a => a !== area)
        : [...currentAreas, area]
      const updated = { ...prev, focusAreas: newAreas }
      saveSettings(updated)
      return updated
    })
  }

  const handleSave = () => {
    saveSettings(settings)
    setSaveMsg('Settings saved successfully!')
    setTimeout(() => setSaveMsg(''), 3000)
  }

  return (
    <div className="space-y-6">
      {/* Reminder Schedule */}
      <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
        <CardHeader>
          <CardTitle className="text-base font-medium tracking-tight">Reminder Preferences</CardTitle>
        </CardHeader>
        <CardContent className="space-y-5">
          {/* Morning */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-amber-50 rounded-lg">
                <FiSun size={16} className="text-amber-500" />
              </div>
              <div>
                <p className="text-sm font-medium">Morning Boost</p>
                <p className="text-xs text-muted-foreground">Start your day with positivity</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Input
                type="time"
                value={settings.morningTime}
                onChange={(e) => updateSetting('morningTime', e.target.value)}
                className="w-28 text-xs rounded-lg h-8"
              />
              <Switch
                checked={settings.morningEnabled}
                onCheckedChange={(v) => updateSetting('morningEnabled', v)}
              />
            </div>
          </div>

          <Separator className="bg-[hsl(350,25%,88%)]/50" />

          {/* Midday */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-blue-50 rounded-lg">
                <FiStar size={16} className="text-blue-500" />
              </div>
              <div>
                <p className="text-sm font-medium">Midday Grounding</p>
                <p className="text-xs text-muted-foreground">A calming check-in</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Input
                type="time"
                value={settings.middayTime}
                onChange={(e) => updateSetting('middayTime', e.target.value)}
                className="w-28 text-xs rounded-lg h-8"
              />
              <Switch
                checked={settings.middayEnabled}
                onCheckedChange={(v) => updateSetting('middayEnabled', v)}
              />
            </div>
          </div>

          <Separator className="bg-[hsl(350,25%,88%)]/50" />

          {/* Evening */}
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="p-2 bg-indigo-50 rounded-lg">
                <FiMoon size={16} className="text-indigo-500" />
              </div>
              <div>
                <p className="text-sm font-medium">Evening Reflection</p>
                <p className="text-xs text-muted-foreground">Wind down with gratitude</p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Input
                type="time"
                value={settings.eveningTime}
                onChange={(e) => updateSetting('eveningTime', e.target.value)}
                className="w-28 text-xs rounded-lg h-8"
              />
              <Switch
                checked={settings.eveningEnabled}
                onCheckedChange={(v) => updateSetting('eveningEnabled', v)}
              />
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Focus Areas */}
      <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
        <CardHeader>
          <CardTitle className="text-base font-medium tracking-tight">Focus Areas</CardTitle>
          <p className="text-xs text-muted-foreground mt-1">Select areas where you want personalized support.</p>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2">
            {STRUGGLE_TAGS.map(area => {
              const isSelected = Array.isArray(settings.focusAreas) && settings.focusAreas.includes(area)
              return (
                <button
                  key={area}
                  onClick={() => toggleFocusArea(area)}
                  className={`p-3 rounded-xl text-sm text-left font-medium transition-all duration-200 border ${isSelected ? 'bg-[hsl(346,77%,50%)] text-white border-[hsl(346,77%,50%)] shadow-sm' : 'bg-white/50 text-[hsl(350,30%,15%)] border-[hsl(350,25%,88%)] hover:bg-[hsl(350,25%,92%)]'}`}
                >
                  {area}
                </button>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Intervention Sensitivity */}
      <Card className="bg-white/75 backdrop-blur-[16px] border border-white/[0.18] rounded-xl shadow-md">
        <CardHeader>
          <CardTitle className="text-base font-medium tracking-tight">Smart Intervention Sensitivity</CardTitle>
          <p className="text-xs text-muted-foreground mt-1">Control how quickly the app suggests talking to your coach when it detects a low mood pattern.</p>
        </CardHeader>
        <CardContent>
          <div className="flex gap-2">
            {['low', 'medium', 'high'].map(level => (
              <button
                key={level}
                onClick={() => updateSetting('interventionSensitivity', level)}
                className={`flex-1 p-3 rounded-xl text-sm font-medium capitalize transition-all duration-200 border ${settings.interventionSensitivity === level ? 'bg-[hsl(346,77%,50%)] text-white border-[hsl(346,77%,50%)]' : 'bg-white/50 text-[hsl(350,30%,15%)] border-[hsl(350,25%,88%)] hover:bg-[hsl(350,25%,92%)]'}`}
              >
                {level}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Save */}
      <Button onClick={handleSave} className="w-full bg-[hsl(346,77%,50%)] hover:bg-[hsl(346,77%,45%)] text-white rounded-xl">
        Save All Settings
      </Button>
      {saveMsg && (
        <div className="flex items-center gap-2 text-sm text-emerald-600 bg-emerald-50 rounded-xl px-4 py-2">
          <FiCheckCircle size={14} />
          {saveMsg}
        </div>
      )}
    </div>
  )
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function Page() {
  const [screen, setScreen] = useState('dashboard')
  const [sidebarOpen, setSidebarOpen] = useState(true)
  const [sampleMode, setSampleMode] = useState(false)
  const [activeAgentId, setActiveAgentId] = useState<string | null>(null)
  const [greeting, setGreeting] = useState('')

  // Data state
  const [moodEntries, setMoodEntries] = useState<MoodEntry[]>([])
  const [reminders, setReminders] = useState<ReminderEntry[]>([])
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([])
  const [dailyAffirmation, setDailyAffirmation] = useState<any>(null)
  const [loadingAffirmation, setLoadingAffirmation] = useState(false)

  // Initialize data from localStorage
  useEffect(() => {
    setGreeting(getGreeting())
    setMoodEntries(getMoodEntries())
    setReminders(getReminders())
    const cached = getDailyAffirmation()
    if (cached) {
      setDailyAffirmation(cached)
    } else {
      fetchDailyAffirmation()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Sample data toggle
  useEffect(() => {
    if (sampleMode) {
      setMoodEntries(getSampleMoodEntries())
      setReminders(getSampleReminders())
      setChatMessages(getSampleChatMessages())
      setDailyAffirmation({
        message: 'A new day is a fresh canvas. Paint it with intention and kindness toward yourself.',
        affirmation: 'Today I choose progress over perfection.',
        type: 'morning_boost',
        is_intervention: false,
        intervention_prompt: '',
      })
    } else {
      setMoodEntries(getMoodEntries())
      setReminders(getReminders())
      setChatMessages([])
      const cached = getDailyAffirmation()
      setDailyAffirmation(cached)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sampleMode])

  const fetchDailyAffirmation = async () => {
    setLoadingAffirmation(true)
    setActiveAgentId(REMINDER_AGENT)
    try {
      const result = await callAIAgent('Give me a morning motivational affirmation for today.', REMINDER_AGENT)
      if (result.success) {
        const parsed = parseAgentResponse(result)
        setDailyAffirmation(parsed)
        saveDailyAffirmation(parsed)
      }
    } catch { /* silent */ }
    setLoadingAffirmation(false)
    setActiveAgentId(null)
  }

  const navItems = [
    { key: 'dashboard', label: 'Dashboard', icon: FiHome },
    { key: 'coach', label: 'Coach Chat', icon: FiMessageCircle },
    { key: 'mood', label: 'Mood Tracker', icon: FiSmile },
    { key: 'reminders', label: 'Reminders', icon: FiBell },
    { key: 'settings', label: 'Settings', icon: FiSettings },
  ]

  const currentLabel = navItems.find(n => n.key === screen)?.label ?? 'Dashboard'

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-background text-foreground flex">
        {/* Sidebar */}
        <aside
          className={`fixed top-0 left-0 h-full z-30 transition-all duration-300 bg-[hsl(350,28%,95%)] border-r border-[hsl(350,25%,88%)] flex flex-col ${sidebarOpen ? 'w-60' : 'w-0 md:w-16'} overflow-hidden`}
        >
          {/* Sidebar Header */}
          <div className="p-4 flex items-center gap-3 flex-shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[hsl(346,77%,50%)] to-[hsl(330,65%,45%)] flex items-center justify-center flex-shrink-0">
              <FiHeart size={18} className="text-white" />
            </div>
            {sidebarOpen && (
              <span className="font-serif text-lg font-semibold tracking-tight text-foreground">MindsetCoach</span>
            )}
          </div>

          <Separator className="bg-[hsl(350,25%,88%)]" />

          {/* Nav Items */}
          <nav className="flex-1 py-3 px-2 space-y-1">
            {navItems.map(item => {
              const Icon = item.icon
              const isActive = screen === item.key
              return (
                <button
                  key={item.key}
                  onClick={() => {
                    setScreen(item.key)
                    if (window.innerWidth < 768) setSidebarOpen(false)
                  }}
                  className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-200 ${isActive ? 'bg-[hsl(346,77%,50%)] text-white shadow-sm' : 'text-[hsl(350,30%,15%)] hover:bg-[hsl(350,25%,90%)]'}`}
                >
                  <Icon size={18} className="flex-shrink-0" />
                  {sidebarOpen && <span>{item.label}</span>}
                </button>
              )
            })}
          </nav>

          {/* Mood Streak Badge at bottom */}
          {sidebarOpen && (
            <div className="p-4 flex-shrink-0">
              <div className="p-3 rounded-xl bg-white/60 border border-white/20">
                <p className="text-[10px] font-medium text-muted-foreground uppercase tracking-tight mb-2">7-Day Streak</p>
                <MoodStreakDots entries={moodEntries} />
              </div>
            </div>
          )}
        </aside>

        {/* Main Content */}
        <main className={`flex-1 transition-all duration-300 ${sidebarOpen ? 'ml-60' : 'ml-0 md:ml-16'}`}>
          {/* Top Header */}
          <header className="sticky top-0 z-20 backdrop-blur-[16px] bg-white/60 border-b border-[hsl(350,25%,88%)]">
            <div className="flex items-center justify-between px-4 md:px-6 py-3">
              <div className="flex items-center gap-3">
                <button
                  onClick={() => setSidebarOpen(!sidebarOpen)}
                  className="p-2 rounded-lg hover:bg-[hsl(350,25%,92%)] transition-colors"
                >
                  {sidebarOpen ? <FiChevronLeft size={18} /> : <FiMenu size={18} />}
                </button>
                <div>
                  <h1 className="text-sm font-medium tracking-tight">{currentLabel}</h1>
                  <p className="text-xs text-muted-foreground">{greeting}</p>
                </div>
              </div>
              <div className="flex items-center gap-3">
                {/* Sample Data Toggle */}
                <div className="flex items-center gap-2">
                  <Label htmlFor="sample-toggle" className="text-xs text-muted-foreground cursor-pointer">Sample Data</Label>
                  <Switch
                    id="sample-toggle"
                    checked={sampleMode}
                    onCheckedChange={setSampleMode}
                  />
                </div>
                {/* Mini Mood Streak */}
                <div className="hidden md:flex items-center gap-1">
                  {getMoodStreak(moodEntries).map((e, i) => {
                    const ml = MOOD_LEVELS.find(m => m.level === e.moodLevel)
                    return (
                      <div
                        key={i}
                        className={`w-3 h-3 rounded-full ${e.moodLevel > 0 ? (ml?.color ?? 'bg-gray-200') : 'bg-gray-200'}`}
                      />
                    )
                  })}
                </div>
              </div>
            </div>
          </header>

          {/* Screen Content */}
          <div className="p-4 md:p-6 max-w-4xl mx-auto">
            {screen === 'dashboard' && (
              <DashboardScreen
                moodEntries={moodEntries}
                reminders={reminders}
                dailyAffirmation={dailyAffirmation}
                loadingAffirmation={loadingAffirmation}
                onNavigate={setScreen}
                activeAgentId={activeAgentId}
              />
            )}
            {screen === 'coach' && (
              <CoachChatScreen
                messages={chatMessages}
                setMessages={setChatMessages}
                setActiveAgentId={setActiveAgentId}
              />
            )}
            {screen === 'mood' && (
              <MoodTrackerScreen
                moodEntries={moodEntries}
                setMoodEntries={setMoodEntries}
                setActiveAgentId={setActiveAgentId}
              />
            )}
            {screen === 'reminders' && (
              <RemindersScreen
                reminders={reminders}
                setReminders={setReminders}
                setActiveAgentId={setActiveAgentId}
                onNavigate={setScreen}
              />
            )}
            {screen === 'settings' && (
              <SettingsScreen />
            )}
          </div>
        </main>

        {/* Mobile sidebar overlay */}
        {sidebarOpen && (
          <div
            className="fixed inset-0 bg-black/20 backdrop-blur-sm z-20 md:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        )}
      </div>
    </ErrorBoundary>
  )
}
