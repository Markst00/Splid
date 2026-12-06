import { useEffect, useMemo, useState, type FormEvent } from 'react'
import './App.css'

type Category = 'Unterkunft' | 'Essen' | 'Transport' | 'Aktivität' | 'Sonstiges'
type View = 'Übersicht' | 'Aktivitäten' | 'Freunde'

type Member = {
  id: string
  name: string
  initials: string
  color: string
}

type Expense = {
  id: string
  description: string
  amountCents: number
  paidById: string
  participantIds: string[]
  category: Category
  date: string
}

const CURRENT_USER_ID = 'lena'
const STORAGE_KEY = 'splid:lisbon-expenses:v1'
const CATEGORIES: Category[] = ['Unterkunft', 'Essen', 'Transport', 'Aktivität', 'Sonstiges']

const MEMBERS: Member[] = [
  { id: 'lena', name: 'Lena Fischer', initials: 'LF', color: 'lavender' },
  { id: 'mia', name: 'Mia Wagner', initials: 'MW', color: 'peach' },
  { id: 'jonas', name: 'Jonas Weber', initials: 'JW', color: 'blue' },
  { id: 'rafa', name: 'Rafa Müller', initials: 'RM', color: 'yellow' },
]

const SEED_EXPENSES: Expense[] = [
  {
    id: 'stay',
    description: 'Apartment Alfama',
    amountCents: 42000,
    paidById: 'rafa',
    participantIds: MEMBERS.map((member) => member.id),
    category: 'Unterkunft',
    date: '2026-12-03',
  },
  {
    id: 'dinner',
    description: 'Abendessen bei Taberna',
    amountCents: 11640,
    paidById: 'lena',
    participantIds: MEMBERS.map((member) => member.id),
    category: 'Essen',
    date: '2026-12-04',
  },
  {
    id: 'taxi',
    description: 'Taxi nach Bairro Alto',
    amountCents: 3800,
    paidById: 'jonas',
    participantIds: ['jonas', 'mia'],
    category: 'Transport',
    date: '2026-12-05',
  },
  {
    id: 'market',
    description: 'Pastéis & Frühstück',
    amountCents: 6250,
    paidById: 'mia',
    participantIds: MEMBERS.map((member) => member.id),
    category: 'Essen',
    date: '2026-12-05',
  },
]

const euro = new Intl.NumberFormat('de-DE', {
  style: 'currency',
  currency: 'EUR',
})

function formatMoney(cents: number) {
  return euro.format(cents / 100)
}

function getMember(id: string) {
  return MEMBERS.find((member) => member.id === id) ?? MEMBERS[0]
}

function isExpense(value: unknown): value is Expense {
  if (typeof value !== 'object' || value === null) return false
  if (
    !('id' in value) ||
    !('description' in value) ||
    !('amountCents' in value) ||
    !('paidById' in value) ||
    !('participantIds' in value) ||
    !('category' in value) ||
    !('date' in value)
  ) {
    return false
  }

  const date = typeof value.date === 'string' ? new Date(`${value.date}T12:00:00`) : null
  const validDate =
    date !== null &&
    !Number.isNaN(date.getTime()) &&
    date.toISOString().slice(0, 10) === value.date

  return (
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.description === 'string' &&
    value.description.trim().length > 0 &&
    typeof value.amountCents === 'number' &&
    Number.isSafeInteger(value.amountCents) &&
    value.amountCents > 0 &&
    typeof value.paidById === 'string' &&
    MEMBERS.some((member) => member.id === value.paidById) &&
    Array.isArray(value.participantIds) &&
    value.participantIds.length > 0 &&
    value.participantIds.every(
      (id) => typeof id === 'string' && MEMBERS.some((member) => member.id === id),
    ) &&
    new Set(value.participantIds).size === value.participantIds.length &&
    CATEGORIES.some((category) => category === value.category) &&
    validDate
  )
}

function getBalances(expenses: Expense[]) {
  const balances = Object.fromEntries(MEMBERS.map((member) => [member.id, 0])) as Record<
    string,
    number
  >

  for (const expense of expenses) {
    const participants = expense.participantIds
    if (participants.length === 0) continue

    balances[expense.paidById] = (balances[expense.paidById] ?? 0) + expense.amountCents
    const equalShare = Math.floor(expense.amountCents / participants.length)
    const remainder = expense.amountCents % participants.length

    participants.forEach((memberId, index) => {
      balances[memberId] =
        (balances[memberId] ?? 0) - equalShare - (index < remainder ? 1 : 0)
    })
  }

  return balances
}

function getShare(expense: Expense, memberId: string) {
  const index = expense.participantIds.indexOf(memberId)
  if (index === -1 || expense.participantIds.length === 0) return 0

  const equalShare = Math.floor(expense.amountCents / expense.participantIds.length)
  const remainder = expense.amountCents % expense.participantIds.length
  return equalShare + (index < remainder ? 1 : 0)
}

function loadSavedExpenses() {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY)
    if (!saved) return { expenses: SEED_EXPENSES, error: '' }

    const parsed: unknown = JSON.parse(saved)
    if (!Array.isArray(parsed) || !parsed.every(isExpense)) {
      throw new Error('Die gespeicherten Ausgaben haben ein ungültiges Format.')
    }

    return { expenses: parsed, error: '' }
  } catch {
    return {
      expenses: SEED_EXPENSES,
      error:
        'Gespeicherte Ausgaben konnten nicht geladen werden. Neue Änderungen bleiben nur für diese Sitzung erhalten.',
    }
  }
}

function getCategoryIcon(category: Category) {
  switch (category) {
    case 'Unterkunft':
      return '⌂'
    case 'Essen':
      return '✳'
    case 'Transport':
      return '↗'
    case 'Aktivität':
      return '✦'
    case 'Sonstiges':
      return '·'
  }
}

function Avatar({ member, size = 'normal' }: { member: Member; size?: 'normal' | 'small' }) {
  return (
    <span className={`avatar avatar-${member.color} avatar-${size}`} aria-label={member.name}>
      {member.initials}
    </span>
  )
}

function App() {
  const [initialStorage] = useState(loadSavedExpenses)
  const [expenses, setExpenses] = useState(initialStorage.expenses)
  const [activeView, setActiveView] = useState<View>('Übersicht')
  const [isAddOpen, setIsAddOpen] = useState(false)
  const [storageError, setStorageError] = useState(initialStorage.error)
  const [toast, setToast] = useState('')

  useEffect(() => {
    if (!toast) return
    const timeout = window.setTimeout(() => setToast(''), 2800)
    return () => window.clearTimeout(timeout)
  }, [toast])

  const balances = useMemo(() => getBalances(expenses), [expenses])
  const currentBalance = balances[CURRENT_USER_ID] ?? 0
  const totalSpent = expenses.reduce((total, expense) => total + expense.amountCents, 0)
  const sortedExpenses = [...expenses].sort((a, b) => b.date.localeCompare(a.date))

  function addExpense(expense: Expense) {
    const nextExpenses = [expense, ...expenses]
    setExpenses(nextExpenses)
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextExpenses))
      setStorageError('')
    } catch {
      setStorageError('Speichern ist nicht möglich. Deine Änderungen bleiben nur für diese Sitzung erhalten.')
    }
    setIsAddOpen(false)
    setToast('Ausgabe hinzugefügt')
  }

  const pageTitle =
    activeView === 'Übersicht'
      ? 'Lissabon mit Freunden'
      : activeView === 'Aktivitäten'
        ? 'Alle Aktivitäten'
        : 'Deine Gruppe'

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#" aria-label="Splid Übersicht">
          <span className="brand-mark" aria-hidden="true">
            s
          </span>
          <span>splid</span>
        </a>

        <div className="sidebar-label">MENÜ</div>
        <nav className="main-nav" aria-label="Hauptnavigation">
          {(['Übersicht', 'Aktivitäten', 'Freunde'] as View[]).map((view) => (
            <button
              className={`nav-link ${activeView === view ? 'nav-link-active' : ''}`}
              key={view}
              onClick={() => setActiveView(view)}
              type="button"
            >
              <span className="nav-symbol" aria-hidden="true">
                {view === 'Übersicht' ? '⌂' : view === 'Aktivitäten' ? '↗' : '◎'}
              </span>
              {view}
              {view === 'Aktivitäten' && <span className="nav-count">{expenses.length}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-label trip-label">DEINE GRUPPE</div>
        <button className="trip-link" onClick={() => setActiveView('Übersicht')} type="button">
          <span className="trip-icon" aria-hidden="true">
            L
          </span>
          <span>
            <strong>Lissabon</strong>
            <small>3.–7. Dezember</small>
          </span>
          <span className="trip-chevron" aria-hidden="true">
            ›
          </span>
        </button>

        <div className="sidebar-bottom">
          <div className="sidebar-tip">
            <span className="tip-spark" aria-hidden="true">
              ✦
            </span>
            <p>Gemeinsam reisen. Fair teilen.</p>
            <span>Ganz ohne Kopfrechnen.</span>
          </div>
          <button className="profile-button" onClick={() => setActiveView('Freunde')} type="button">
            <Avatar member={getMember(CURRENT_USER_ID)} size="small" />
            <span>
              <strong>Lena Fischer</strong>
              <small>Dein Profil</small>
            </span>
            <span className="profile-dots" aria-hidden="true">
              ···
            </span>
          </button>
        </div>
      </aside>

      <main className="main-content">
        <header className="topbar">
          <div className="breadcrumbs">
            <span>Gruppen</span>
            <span className="breadcrumb-separator">/</span>
            <strong>{activeView === 'Freunde' ? 'Lissabon' : pageTitle}</strong>
          </div>
          <div className="topbar-actions">
            <span className="trip-status">
              <span className="status-dot" />
              Reise läuft
            </span>
            <Avatar member={getMember(CURRENT_USER_ID)} size="small" />
          </div>
        </header>

        <div className="page-content">
          <section className="page-heading">
            <div>
              <p className="eyebrow">DEZEMBER 2026 <span>·</span> 4 PERSONEN</p>
              <h1>{pageTitle}</h1>
              <p className="page-subtitle">
                {activeView === 'Übersicht'
                  ? 'Alle Ausgaben und Salden für euren gemeinsamen Trip.'
                  : activeView === 'Aktivitäten'
                    ? 'Jede gemeinsame Ausgabe auf einen Blick.'
                    : 'Wer ist dabei und wie sieht der aktuelle Saldo aus?'}
              </p>
            </div>
            <button className="button button-primary add-expense-button" onClick={() => setIsAddOpen(true)} type="button">
              <span aria-hidden="true">＋</span>
              Ausgabe hinzufügen
            </button>
          </section>

          {storageError && (
            <div className="storage-notice" role="status">
              <span>{storageError}</span>
              <button onClick={() => setStorageError('')} aria-label="Hinweis schließen" type="button">
                ×
              </button>
            </div>
          )}

          {activeView === 'Übersicht' && (
            <>
              <section className="balance-banner" aria-label="Dein Gruppensaldo">
                <div className="balance-copy">
                  <span className="balance-label">DEIN AKTUELLER SALDO</span>
                  <strong className="balance-amount">{formatMoney(Math.abs(currentBalance))}</strong>
                  <span className="balance-description">
                    {currentBalance > 0
                      ? 'Dir steht dieser Betrag noch zu.'
                      : currentBalance < 0
                        ? 'Diesen Betrag musst du noch ausgleichen.'
                        : 'Ihr seid gerade komplett ausgeglichen.'}
                  </span>
                </div>
                <div className="banner-divider" />
                <div className="banner-summary">
                  <span className="banner-summary-icon" aria-hidden="true">
                    ↗
                  </span>
                  <div>
                    <span>Gemeinsam ausgegeben</span>
                    <strong>{formatMoney(totalSpent)}</strong>
                  </div>
                </div>
                <button
                  className="banner-action"
                  onClick={() => setActiveView('Freunde')}
                  type="button"
                  aria-label="Salden der Gruppe ansehen"
                >
                  <span aria-hidden="true">↗</span>
                </button>
                <span className="banner-orbit orbit-one" />
                <span className="banner-orbit orbit-two" />
              </section>

              <section className="overview-grid">
                <div className="activity-panel">
                  <div className="section-heading">
                    <div>
                      <h2>Letzte Ausgaben</h2>
                      <p>Was in Lissabon zusammengekommen ist</p>
                    </div>
                    <button className="text-button" onClick={() => setActiveView('Aktivitäten')} type="button">
                      Alle ansehen <span aria-hidden="true">→</span>
                    </button>
                  </div>
                  <ExpenseList expenses={sortedExpenses.slice(0, 4)} />
                </div>

                <MembersPanel balances={balances} onViewAll={() => setActiveView('Freunde')} />
              </section>
            </>
          )}

          {activeView === 'Aktivitäten' && (
            <section className="activity-panel full-panel">
              <div className="section-heading">
                <div>
                  <h2>Alle Ausgaben</h2>
                  <p>{expenses.length} Einträge in dieser Gruppe</p>
                </div>
                <span className="total-pill">{formatMoney(totalSpent)} gesamt</span>
              </div>
              <ExpenseList expenses={sortedExpenses} />
            </section>
          )}

          {activeView === 'Freunde' && (
            <section className="friends-view">
              <div className="section-heading friends-heading">
                <div>
                  <h2>Mitglieder & Salden</h2>
                  <p>Der Saldo ergibt sich aus dem, was jede Person bezahlt und geteilt hat.</p>
                </div>
                <span className="member-count">{MEMBERS.length} Personen</span>
              </div>
              <div className="friends-list">
                {MEMBERS.map((member) => (
                  <div className="friend-row" key={member.id}>
                    <Avatar member={member} />
                    <div className="friend-name">
                      <strong>{member.name}</strong>
                      {member.id === CURRENT_USER_ID && <span>Du</span>}
                    </div>
                    <span className={`friend-balance ${(balances[member.id] ?? 0) >= 0 ? 'is-positive' : 'is-negative'}`}>
                      {(balances[member.id] ?? 0) > 0 && '+'}
                      {formatMoney(balances[member.id] ?? 0)}
                    </span>
                    <span className="friend-balance-caption">
                      {(balances[member.id] ?? 0) > 0
                        ? 'bekommt zurück'
                        : (balances[member.id] ?? 0) < 0
                          ? 'muss ausgleichen'
                          : 'ausgeglichen'}
                    </span>
                  </div>
                ))}
              </div>
              <div className="balance-note">
                <span className="note-icon" aria-hidden="true">i</span>
                <p>
                  Positive Salden bedeuten, dass jemand mehr bezahlt hat als den eigenen Anteil.
                  Negative Salden zeigen, dass noch etwas ausgeglichen werden muss.
                </p>
              </div>
            </section>
          )}

          <footer className="page-footer">
            <span>Alle Beträge in Euro</span>
            <span>Geteilt, nicht kompliziert.</span>
          </footer>
        </div>
      </main>

      {isAddOpen && <AddExpenseDialog onClose={() => setIsAddOpen(false)} onSubmit={addExpense} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}

function ExpenseList({ expenses }: { expenses: Expense[] }) {
  if (expenses.length === 0) {
    return (
      <div className="empty-state">
        <span className="empty-mark" aria-hidden="true">＋</span>
        <strong>Noch keine Ausgaben</strong>
        <span>Füge die erste gemeinsame Ausgabe hinzu.</span>
      </div>
    )
  }

  return (
    <div className="expense-list">
      {expenses.map((expense) => {
        const payer = getMember(expense.paidById)
        const share = getShare(expense, CURRENT_USER_ID)
        const date = new Intl.DateTimeFormat('de-DE', {
          day: '2-digit',
          month: 'short',
        }).format(new Date(`${expense.date}T12:00:00`))

        return (
          <article className="expense-row" key={expense.id}>
            <div className={`category-icon category-${expense.category.toLowerCase()}`} aria-hidden="true">
              {getCategoryIcon(expense.category)}
            </div>
            <div className="expense-details">
              <strong>{expense.description}</strong>
              <span>
              {expense.paidById === CURRENT_USER_ID
                ? 'Du hast bezahlt'
                : `${payer.name.split(' ')[0]} hat bezahlt`}
              {' '}<span className="detail-separator">·</span>{' '}
              {expense.participantIds.length} Personen
              </span>
            </div>
            <div className="expense-share">
              <strong>{formatMoney(expense.amountCents)}</strong>
              <span>
                {share > 0 ? `Dein Anteil ${formatMoney(share)}` : 'Nicht beteiligt'}
              </span>
            </div>
            <time className="expense-date" dateTime={expense.date}>{date}</time>
          </article>
        )
      })}
    </div>
  )
}

function MembersPanel({
  balances,
  onViewAll,
}: {
  balances: Record<string, number>
  onViewAll: () => void
}) {
  return (
    <aside className="members-panel">
      <div className="section-heading compact-heading">
        <div>
          <h2>Deine Gruppe</h2>
          <p>4 Reisende</p>
        </div>
        <button className="icon-button" onClick={onViewAll} type="button" aria-label="Alle Mitglieder ansehen">
          <span aria-hidden="true">→</span>
        </button>
      </div>
      <div className="member-list">
        {MEMBERS.map((member) => {
          const balance = balances[member.id] ?? 0
          return (
            <div className="member-row" key={member.id}>
              <Avatar member={member} size="small" />
              <div className="member-info">
                <strong>{member.id === CURRENT_USER_ID ? 'Du' : member.name.split(' ')[0]}</strong>
                <span>{member.id === CURRENT_USER_ID ? 'Lena Fischer' : member.name}</span>
              </div>
              <span className={`member-balance ${balance >= 0 ? 'is-positive' : 'is-negative'}`}>
                {balance > 0 ? '+' : ''}{formatMoney(balance)}
              </span>
            </div>
          )
        })}
      </div>
      <button className="invite-button" onClick={onViewAll} type="button">
        <span aria-hidden="true">＋</span>
        Mitglieder & Salden
      </button>
    </aside>
  )
}

function AddExpenseDialog({
  onClose,
  onSubmit,
}: {
  onClose: () => void
  onSubmit: (expense: Expense) => void
}) {
  const [description, setDescription] = useState('')
  const [amount, setAmount] = useState('')
  const [paidById, setPaidById] = useState(CURRENT_USER_ID)
  const [category, setCategory] = useState<Category>('Essen')
  const [participantIds, setParticipantIds] = useState(MEMBERS.map((member) => member.id))
  const [formError, setFormError] = useState('')

  useEffect(() => {
    function handleEscape(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', handleEscape)
    return () => window.removeEventListener('keydown', handleEscape)
  }, [onClose])

  function toggleParticipant(id: string) {
    setParticipantIds((current) =>
      current.includes(id) ? current.filter((participantId) => participantId !== id) : [...current, id],
    )
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const normalizedAmount = Number(amount.replace(',', '.'))
    const amountCents = Math.round(normalizedAmount * 100)

    if (!description.trim()) {
      setFormError('Gib der Ausgabe einen Namen.')
      return
    }
    if (!Number.isFinite(normalizedAmount) || amountCents <= 0) {
      setFormError('Gib einen Betrag größer als 0 € ein.')
      return
    }
    if (participantIds.length === 0) {
      setFormError('Wähle mindestens eine Person für die Aufteilung aus.')
      return
    }

    onSubmit({
      id: crypto.randomUUID(),
      description: description.trim(),
      amountCents,
      paidById,
      participantIds,
      category,
      date: new Date().toISOString().slice(0, 10),
    })
  }

  return (
    <div className="dialog-backdrop" onMouseDown={(event) => {
      if (event.target === event.currentTarget) onClose()
    }}>
      <section className="expense-dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <div className="dialog-header">
          <div>
            <span className="eyebrow">LISSABON · GEMEINSAME AUSGABE</span>
            <h2 id="dialog-title">Was habt ihr ausgegeben?</h2>
          </div>
          <button className="dialog-close" onClick={onClose} type="button" aria-label="Dialog schließen">
            ×
          </button>
        </div>

        <form onSubmit={handleSubmit}>
          <label className="field-label" htmlFor="expense-description">Beschreibung</label>
          <input
            autoFocus
            id="expense-description"
            className="form-input"
            onChange={(event) => setDescription(event.target.value)}
            placeholder="z. B. Abendessen am Meer"
            value={description}
          />

          <div className="form-row">
            <div className="form-field">
              <label className="field-label" htmlFor="expense-amount">Betrag</label>
              <div className="amount-input-wrap">
                <input
                  id="expense-amount"
                  className="form-input"
                  inputMode="decimal"
                  onChange={(event) => setAmount(event.target.value)}
                  placeholder="0,00"
                  value={amount}
                />
                <span>EUR</span>
              </div>
            </div>
            <div className="form-field">
              <label className="field-label" htmlFor="expense-category">Kategorie</label>
              <select
                id="expense-category"
                className="form-input"
                onChange={(event) => setCategory(event.target.value as Category)}
                value={category}
              >
                {CATEGORIES.map((item) => <option key={item} value={item}>{item}</option>)}
              </select>
            </div>
          </div>

          <label className="field-label" htmlFor="expense-payer">Bezahlt von</label>
          <select
            id="expense-payer"
            className="form-input"
            onChange={(event) => setPaidById(event.target.value)}
            value={paidById}
          >
            {MEMBERS.map((member) => <option key={member.id} value={member.id}>{member.name}</option>)}
          </select>

          <fieldset className="participant-fieldset">
            <legend className="field-label">Aufteilen mit</legend>
            <div className="participant-list">
              {MEMBERS.map((member) => (
                <label className={`participant-option ${participantIds.includes(member.id) ? 'participant-selected' : ''}`} key={member.id}>
                  <input
                    checked={participantIds.includes(member.id)}
                    onChange={() => toggleParticipant(member.id)}
                    type="checkbox"
                  />
                  <Avatar member={member} size="small" />
                  <span>{member.id === CURRENT_USER_ID ? 'Du' : member.name.split(' ')[0]}</span>
                  <span className="checkmark" aria-hidden="true">✓</span>
                </label>
              ))}
            </div>
          </fieldset>

          {formError && <p className="form-error" role="alert">{formError}</p>}

          <div className="dialog-actions">
            <button className="button button-secondary" onClick={onClose} type="button">Abbrechen</button>
            <button className="button button-primary" type="submit">Ausgabe speichern</button>
          </div>
        </form>
      </section>
    </div>
  )
}

export default App
