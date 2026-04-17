import { useState, useEffect } from 'react'
import { Play, Square, Edit2, TrendingUp, TrendingDown, Calendar, DollarSign } from 'lucide-react'
import Dexie from 'dexie'

const db = new Dexie('FicheroDB')
db.version(1).stores({
  entries: 'date',
  settings: 'key'
})

const motivationalQuotes = [
  "Â¡Cada minuto cuenta en tu camino al Ã©xito!",
  "Â¡Tu esfuerzo vale oro, sigue asÃ­!",
  "Â¡El tiempo es tu aliado, Ãºsalo sabiamente!",
  "Â¡Cada hora trabajada es un paso hacia tus sueÃ±os!",
  "Â¡Tu dedicaciÃ³n es inspiradora!",
  "Â¡El Ã©xito se construye minuto a minuto!",
  "Â¡Sigue brillando, tu trabajo lo vale!",
  "Â¡Cada dÃ­a es una nueva oportunidad!"
]

const defaultSettings = {
  hourlyRate: 1000,
  fridayBonus: 25000
}

function App() {
  const [entries, setEntries] = useState([])
  const [currentDate, setCurrentDate] = useState(new Date().toISOString().split('T')[0])
  const [hourlyRate, setHourlyRate] = useState(1000)
  const [fridayBonus, setFridayBonus] = useState(25000)
  const [editingEntry, setEditingEntry] = useState(null)
  const [currentTime, setCurrentTime] = useState(new Date())
  const [quote, setQuote] = useState('')
  const [isDataLoaded, setIsDataLoaded] = useState(false)

  const buildPersistedData = (
    nextEntries = entries,
    nextHourlyRate = hourlyRate,
    nextFridayBonus = fridayBonus
  ) => ({
    entries: nextEntries,
    settings: {
      hourlyRate: nextHourlyRate,
      fridayBonus: nextFridayBonus
    }
  })

  const loadIndexedDbData = async () => {
    const storedEntries = await db.entries.toArray()
    const rateSettings = await db.settings.get('hourlyRate')
    const bonusSettings = await db.settings.get('fridayBonus')

    return {
      entries: storedEntries,
      settings: {
        hourlyRate: rateSettings?.value ?? defaultSettings.hourlyRate,
        fridayBonus: bonusSettings?.value ?? defaultSettings.fridayBonus
      }
    }
  }

  const syncIndexedDb = async (payload) => {
    await db.entries.clear()
    if (payload.entries.length > 0) {
      await db.entries.bulkAdd(payload.entries)
    }
    await db.settings.put({ key: 'hourlyRate', value: payload.settings.hourlyRate })
    await db.settings.put({ key: 'fridayBonus', value: payload.settings.fridayBonus })
  }

  useEffect(() => {
    const loadData = async () => {
      try {
        const indexedDbData = await loadIndexedDbData()
        const canUseSharedFile = typeof window !== 'undefined' && window.electronAPI?.loadSharedData

        if (canUseSharedFile) {
          const fileData = await window.electronAPI.loadSharedData()
          const fileLooksDefault =
            (fileData?.entries?.length || 0) === 0 &&
            (fileData?.settings?.hourlyRate ?? defaultSettings.hourlyRate) === defaultSettings.hourlyRate &&
            (fileData?.settings?.fridayBonus ?? defaultSettings.fridayBonus) === defaultSettings.fridayBonus
          const shouldSeedFileFromIndexedDb =
            fileLooksDefault &&
            (
              indexedDbData.entries.length > 0 ||
              indexedDbData.settings.hourlyRate !== defaultSettings.hourlyRate ||
              indexedDbData.settings.fridayBonus !== defaultSettings.fridayBonus
            )

          const nextData = shouldSeedFileFromIndexedDb
            ? indexedDbData
            : {
                entries: Array.isArray(fileData?.entries) ? fileData.entries : indexedDbData.entries,
                settings: {
                  hourlyRate:
                    Number(fileData?.settings?.hourlyRate) || indexedDbData.settings.hourlyRate,
                  fridayBonus:
                    Number(fileData?.settings?.fridayBonus) || indexedDbData.settings.fridayBonus
                }
              }

          if (shouldSeedFileFromIndexedDb) {
            await window.electronAPI.saveSharedData(nextData)
          }

          await syncIndexedDb(nextData)
          setEntries(nextData.entries)
          setHourlyRate(nextData.settings.hourlyRate)
          setFridayBonus(nextData.settings.fridayBonus)
        } else {
          setEntries(indexedDbData.entries)
          setHourlyRate(indexedDbData.settings.hourlyRate)
          setFridayBonus(indexedDbData.settings.fridayBonus)
        }
        setIsDataLoaded(true)
      } catch (error) {
        console.error('Error loading persisted data:', error)
        setIsDataLoaded(true)
      }
    }

    loadData()
    setQuote(motivationalQuotes[Math.floor(Math.random() * motivationalQuotes.length)])

    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  useEffect(() => {
    if (!isDataLoaded) return

    const saveData = async () => {
      try {
        const payload = buildPersistedData()
        await syncIndexedDb(payload)

        if (typeof window !== 'undefined' && window.electronAPI?.saveSharedData) {
          await window.electronAPI.saveSharedData(payload)
        }
      } catch (error) {
        console.error('Error saving persisted data:', error)
      }
    }

    saveData()
  }, [entries, hourlyRate, fridayBonus, isDataLoaded])

  const getCurrentEntry = () => entries.find((entry) => entry.date === currentDate)

  const updateEntry = (date, updatedEntry) => {
    setEntries((currentEntries) =>
      currentEntries.map((entry) => (entry.date === date ? updatedEntry : entry))
    )
  }

  const ensureEntryDefaults = (entry) => ({
    ...entry,
    discountedMinutes: Number(entry?.discountedMinutes) || 0,
    paidAmount:
      entry?.paidAmount === '' || entry?.paidAmount === null || entry?.paidAmount === undefined
        ? null
        : Number(entry.paidAmount) || 0
  })

  const getOrCreateEntryForDate = (date) => {
    const existingEntry = entries.find((entry) => entry.date === date)
    return (
      existingEntry || {
        date,
        clockIn: null,
        clockOut: null,
        discountedMinutes: 0,
        paidAmount: null
      }
    )
  }

  const upsertEntry = (date, partialEntry) => {
    const baseEntry = ensureEntryDefaults(getOrCreateEntryForDate(date))
    const nextEntry = {
      ...baseEntry,
      ...partialEntry
    }

    setEntries((currentEntries) => {
      const index = currentEntries.findIndex((entry) => entry.date === date)
      if (index === -1) return [...currentEntries, nextEntry]
      return currentEntries.map((entry) => (entry.date === date ? nextEntry : entry))
    })
  }

  const clockIn = () => {
    const now = new Date()
    const timeStr = now.toTimeString().slice(0, 5)
    upsertEntry(currentDate, { clockIn: timeStr })
  }

  const clockOut = () => {
    const now = new Date()
    const timeStr = now.toTimeString().slice(0, 5)
    upsertEntry(currentDate, { clockOut: timeStr })
  }

  const calculateWorkedMinutes = (clockIn, clockOut, discountedMinutes = 0) => {
    if (!clockIn || !clockOut) return 0
    const [inH, inM] = clockIn.split(':').map(Number)
    const [outH, outM] = clockOut.split(':').map(Number)
    const totalMinutes = outH * 60 + outM - (inH * 60 + inM)
    return Math.max(0, totalMinutes - Math.max(0, Number(discountedMinutes) || 0))
  }

  const calculateHours = (clockIn, clockOut, discountedMinutes = 0) =>
    calculateWorkedMinutes(clockIn, clockOut, discountedMinutes) / 60

  const roundToHalfHour = (hours) => Math.round(hours * 2) / 2

  const isFriday = (dateString) => {
    if (!dateString) return false
    const [year, month, day] = dateString.split('-').map(Number)
    return new Date(year, month - 1, day).getDay() === 5
  }

  const calculateEntryAmounts = (entry) => {
    const normalizedEntry = ensureEntryDefaults(entry)
    const workedHours = calculateHours(
      normalizedEntry.clockIn,
      normalizedEntry.clockOut,
      normalizedEntry.discountedMinutes
    )
    const nominalHours = roundToHalfHour(workedHours)
    const bonusAmount = workedHours > 0 && isFriday(normalizedEntry.date) ? fridayBonus : 0
    const expectedAmount = Math.round(nominalHours * hourlyRate) + bonusAmount

    return {
      workedHours,
      nominalHours,
      expectedAmount,
      bonusAmount
    }
  }

  const getMonthKey = (dateString) => (dateString || '').slice(0, 7)

  const getMonthLabel = (dateString) => {
    if (!dateString) return ''
    const [year, month] = dateString.split('-').map(Number)
    return new Date(year, month - 1, 1).toLocaleDateString('es-AR', {
      month: 'long'
    }).toUpperCase()
  }

  const buildRunningEntries = (sourceEntries) => {
    const sortedEntries = [...sourceEntries]
      .map(ensureEntryDefaults)
      .sort((a, b) => new Date(a.date) - new Date(b.date))

    let carryover = 0

    return sortedEntries.map((entry) => {
      const hasWorkedDay = Boolean(entry.clockIn && entry.clockOut)
      const { workedHours, nominalHours, expectedAmount, bonusAmount } = calculateEntryAmounts(entry)
      const carryoverBefore = carryover
      const carryoverConsumed = Math.min(carryoverBefore, expectedAmount)
      const amountAfterCarryover = Math.max(0, expectedAmount - carryoverBefore)
      const paidAmount = entry.paidAmount ?? amountAfterCarryover
      const remainingCarryover = Math.max(0, carryoverBefore - expectedAmount)
      const newCredit = Math.max(0, paidAmount - amountAfterCarryover)

      carryover = remainingCarryover + newCredit

      return {
        ...entry,
        hasWorkedDay,
        workedHours,
        nominalHours,
        expectedAmount,
        bonusAmount,
        carryoverBefore,
        carryoverConsumed,
        amountAfterCarryover,
        paidAmount,
        newCredit,
        carryoverAfter: carryover
      }
    })
  }

  const calculateBalance = (sourceEntries) => {
    let totalNominalHours = 0
    let totalActualHours = 0
    let totalDiscountedMinutes = 0
    let totalExpectedAmount = 0
    let totalAdjustedAmount = 0
    let totalPaidAmount = 0
    let totalCarryoverConsumed = 0
    let totalBonusAmount = 0
    let currentCarryover = 0

    sourceEntries.forEach((entry) => {
      currentCarryover = entry.carryoverAfter
      if (!entry.hasWorkedDay) return

      totalNominalHours += entry.nominalHours
      totalActualHours += entry.workedHours
      totalDiscountedMinutes += entry.discountedMinutes
      totalExpectedAmount += entry.expectedAmount
      totalBonusAmount += entry.bonusAmount
      totalAdjustedAmount += entry.amountAfterCarryover
      totalPaidAmount += entry.paidAmount
      totalCarryoverConsumed += entry.carryoverConsumed
    })

    return {
      nominal: totalNominalHours,
      actual: totalActualHours,
      difference: totalActualHours - totalNominalHours,
      discountedMinutes: totalDiscountedMinutes,
      expectedAmount: totalExpectedAmount,
      bonusAmount: totalBonusAmount,
      adjustedAmount: totalAdjustedAmount,
      paidAmount: totalPaidAmount,
      carryoverConsumed: totalCarryoverConsumed,
      carryoverAvailable: currentCarryover
    }
  }

  const formatMinutes = (decimalHours) => {
    const hours = Math.floor(Math.abs(decimalHours))
    const minutes = Math.round((Math.abs(decimalHours) - hours) * 60)
    return `${hours}h ${minutes}m`
  }

  const formatTotalMinutes = (minutes) => {
    const safeMinutes = Math.max(0, Math.round(Number(minutes) || 0))
    const hours = Math.floor(safeMinutes / 60)
    const remainingMinutes = safeMinutes % 60
    return `${hours}h ${remainingMinutes}m`
  }

  const runningEntries = buildRunningEntries(entries)
  const currentEntry = ensureEntryDefaults(getOrCreateEntryForDate(currentDate))
  const currentEntryBalance =
    runningEntries.find((entry) => entry.date === currentDate) || {
      ...currentEntry,
      hasWorkedDay: Boolean(currentEntry.clockIn && currentEntry.clockOut),
      ...calculateEntryAmounts(currentEntry),
      carryoverBefore: 0,
      carryoverConsumed: 0,
      amountAfterCarryover: calculateEntryAmounts(currentEntry).expectedAmount,
      paidAmount: currentEntry.paidAmount ?? calculateEntryAmounts(currentEntry).expectedAmount,
      newCredit: 0,
      carryoverAfter: 0
    }

  const monthKey = getMonthKey(currentDate)
  const monthLabel = getMonthLabel(currentDate)
  const monthlyEntries = runningEntries.filter((entry) => getMonthKey(entry.date) === monthKey)
  const monthlyBalance = calculateBalance(monthlyEntries)

  return (
    <div className="min-h-screen bg-gradient-to-br from-luxury-black via-luxury-black-light to-luxury-gray p-4 md:p-8">
      <div className="max-w-4xl mx-auto">
        <div className="text-center mb-8">
          <h1 className="text-5xl md:text-6xl font-pop text-luxury-gold drop-shadow-lg mb-4">
            ðŸ• FICHERO
          </h1>
          <p className="text-xl md:text-2xl text-luxury-gold font-bold bg-luxury-black/50 rounded-full px-6 py-3 inline-block">
            {quote}
          </p>
        </div>

        <div className="bg-luxury-black-light rounded-3xl shadow-2xl p-6 md:p-8 mb-6">
          <div className="flex items-center gap-4 mb-8">
            <Calendar className="w-6 h-6 text-luxury-gold" />
            <input
              type="date"
              value={currentDate}
              onChange={(e) => setCurrentDate(e.target.value)}
              className="text-xl font-bold border-2 border-luxury-gold bg-luxury-black-light text-luxury-gold rounded-xl px-4 py-2 focus:outline-none focus:ring-4 focus:ring-luxury-gold/30"
            />
          </div>

          <div className="flex items-center gap-4 mb-8 bg-luxury-black-light/50 rounded-2xl p-4">
            <DollarSign className="w-6 h-6 text-luxury-gold" />
            <label className="text-lg font-bold text-luxury-gold">Tarifa por hora:</label>
            <input
              type="number"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(parseFloat(e.target.value) || 0)}
              className="text-xl font-bold border-2 border-luxury-gold bg-luxury-black-light text-luxury-gold rounded-xl px-4 py-2 w-32 focus:outline-none focus:ring-4 focus:ring-luxury-gold/30"
            />
            <span className="text-lg font-bold text-luxury-gray-light">ARS</span>
          </div>

          <div className="flex items-center gap-4 mb-8 bg-luxury-black-light/50 rounded-2xl p-4">
            <DollarSign className="w-6 h-6 text-luxury-gold" />
            <label className="text-lg font-bold text-luxury-gold">Bono viernes:</label>
            <input
              type="number"
              value={fridayBonus}
              onChange={(e) => setFridayBonus(parseFloat(e.target.value) || 0)}
              className="text-xl font-bold border-2 border-luxury-gold bg-luxury-black-light text-luxury-gold rounded-xl px-4 py-2 w-40 focus:outline-none focus:ring-4 focus:ring-luxury-gold/30"
            />
            <span className="text-lg font-bold text-luxury-gray-light">ARS</span>
          </div>

          <div className="grid grid-cols-2 gap-4 mb-8">
            <button
              onClick={clockIn}
              className="bg-luxury-gold hover:bg-luxury-gold-light text-luxury-black font-pop text-2xl py-6 rounded-2xl shadow-lg transform hover:scale-105 transition-all duration-200 flex items-center justify-center gap-3"
            >
              <Play className="w-8 h-8" />
              ENTRAR
            </button>
            <button
              onClick={clockOut}
              className="bg-luxury-black hover:bg-luxury-black-light text-luxury-gold font-pop text-2xl py-6 rounded-2xl shadow-lg transform hover:scale-105 transition-all duration-200 flex items-center justify-center gap-3"
            >
              <Square className="w-8 h-8" />
              SALIR
            </button>
          </div>

          <div className="bg-gradient-to-r from-luxury-black-light/50 to-luxury-gray/30 rounded-2xl p-6">
            <h3 className="text-2xl font-pop text-luxury-gold mb-4">Horarios del dÃ­a</h3>
            <div className="grid grid-cols-2 gap-6">
              <div className="text-center">
                <p className="text-lg font-bold text-luxury-gray-light mb-2">Entrada</p>
                {editingEntry === 'clockIn' ? (
                  <input
                    type="time"
                    value={currentEntry.clockIn || ''}
                    onChange={(e) => {
                      updateEntry(currentDate, { ...currentEntry, clockIn: e.target.value })
                      setEditingEntry(null)
                    }}
                    className="text-3xl font-bold text-luxury-gold border-2 border-luxury-gold bg-luxury-black-light rounded-xl px-4 py-2"
                  />
                ) : (
                  <div
                    className="text-3xl font-bold text-luxury-gold cursor-pointer hover:bg-luxury-gold/10 rounded-xl px-4 py-2"
                    onClick={() => setEditingEntry('clockIn')}
                  >
                    {currentEntry.clockIn || '--:--'}
                    <Edit2 className="w-5 h-5 inline ml-2" />
                  </div>
                )}
              </div>
              <div className="text-center">
                <p className="text-lg font-bold text-luxury-gray-light mb-2">Salida</p>
                {editingEntry === 'clockOut' ? (
                  <input
                    type="time"
                    value={currentEntry.clockOut || ''}
                    onChange={(e) => {
                      updateEntry(currentDate, { ...currentEntry, clockOut: e.target.value })
                      setEditingEntry(null)
                    }}
                    className="text-3xl font-bold text-luxury-gold border-2 border-luxury-gold bg-luxury-black-light rounded-xl px-4 py-2"
                  />
                ) : (
                  <div
                    className="text-3xl font-bold text-luxury-gold cursor-pointer hover:bg-luxury-gold/10 rounded-xl px-4 py-2"
                    onClick={() => setEditingEntry('clockOut')}
                  >
                    {currentEntry.clockOut || '--:--'}
                    <Edit2 className="w-5 h-5 inline ml-2" />
                  </div>
                )}
              </div>
            </div>

            <div className="mt-6">
              <p className="text-lg font-bold text-luxury-gray-light mb-2">Minutos descontados</p>
              <input
                type="number"
                min="0"
                step="1"
                value={currentEntry.discountedMinutes}
                onChange={(e) => {
                  const discountedMinutes = Math.max(0, parseInt(e.target.value, 10) || 0)
                  upsertEntry(currentDate, { discountedMinutes })
                }}
                className="text-2xl font-bold border-2 border-luxury-gold bg-luxury-black-light text-luxury-gold rounded-xl px-4 py-2 w-full md:w-48 focus:outline-none focus:ring-4 focus:ring-luxury-gold/30"
              />
            </div>

            {currentEntry.clockIn && currentEntry.clockOut && (
              <div className="mt-6 pt-6 border-t-2 border-luxury-gray/30">
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4 text-center">
                  <div>
                    <p className="text-lg font-bold text-luxury-gray-light">Rango marcado</p>
                    <p className="text-3xl font-pop text-luxury-gold">
                      {calculateHours(currentEntry.clockIn, currentEntry.clockOut).toFixed(2)}h
                    </p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-luxury-gray-light">Horas reales</p>
                    <p className="text-3xl font-pop text-luxury-gold">
                      {currentEntryBalance.workedHours.toFixed(2)}h
                    </p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-luxury-gray-light">Horas nominales</p>
                    <p className="text-3xl font-pop text-luxury-gold-dark">
                      {currentEntryBalance.nominalHours}h
                    </p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-luxury-gray-light">A cuenta aplicada</p>
                    <p className="text-3xl font-pop text-luxury-gold-dark">
                      ${currentEntryBalance.carryoverBefore.toLocaleString()}
                    </p>
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-center">
                  <div>
                    <p className="text-lg font-bold text-luxury-gray-light">Se deberÃ­a cobrar</p>
                    <p className="text-4xl font-pop text-luxury-gold">
                      ${currentEntryBalance.expectedAmount.toLocaleString()}
                    </p>
                  </div>
                  <div>
                    <p className="text-lg font-bold text-luxury-gray-light">A cobrar hoy</p>
                    <p className="text-4xl font-pop text-luxury-gold-dark">
                      ${currentEntryBalance.amountAfterCarryover.toLocaleString()}
                    </p>
                  </div>
                </div>
                {currentEntryBalance.bonusAmount > 0 && (
                  <div className="mt-4 text-center">
                    <p className="text-lg font-bold text-luxury-gray-light">Bono viernes incluido</p>
                    <p className="text-3xl font-pop text-luxury-gold">
                      ${currentEntryBalance.bonusAmount.toLocaleString()}
                    </p>
                  </div>
                )}

                <div className="mt-6 grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div>
                    <p className="text-lg font-bold text-luxury-gray-light mb-2">Dinero pagado ese dÃ­a</p>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={currentEntry.paidAmount ?? currentEntryBalance.amountAfterCarryover}
                      onChange={(e) => {
                        const paidAmount = Math.max(0, parseInt(e.target.value, 10) || 0)
                        upsertEntry(currentDate, { paidAmount })
                      }}
                      className="text-2xl font-bold border-2 border-luxury-gold bg-luxury-black-light text-luxury-gold rounded-xl px-4 py-2 w-full focus:outline-none focus:ring-4 focus:ring-luxury-gold/30"
                    />
                  </div>
                  <div className="bg-luxury-gold/10 rounded-2xl p-4 border border-luxury-gold/30 text-center">
                    <p className="text-lg font-bold text-luxury-gray-light">A cuenta para el dÃ­a siguiente</p>
                    <p className="text-4xl font-pop text-luxury-gold">
                      ${currentEntryBalance.newCredit.toLocaleString()}
                    </p>
                    <p className="text-sm text-luxury-gray mt-2">
                      Se descuenta automÃ¡ticamente del prÃ³ximo dÃ­a trabajado.
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="bg-luxury-black-light rounded-3xl shadow-2xl p-6 md:p-8 mb-6">
          <h2 className="text-3xl font-pop text-luxury-gold mb-6 text-center">ðŸ“Š Resumen de {monthLabel}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-luxury-black rounded-2xl p-6 text-center">
              <p className="text-lg font-bold text-luxury-gray-light mb-2">Horas reales trabajadas</p>
              <p className="text-4xl font-pop text-luxury-gold">{monthlyBalance.actual.toFixed(2)}h</p>
            </div>
            <div className="bg-luxury-black rounded-2xl p-6 text-center">
              <p className="text-lg font-bold text-luxury-gray-light mb-2">Horas nominales cobradas</p>
              <p className="text-4xl font-pop text-luxury-gold-dark">{monthlyBalance.nominal}h</p>
            </div>
            <div
              className={`${monthlyBalance.difference >= 0 ? 'bg-luxury-gold/10' : 'bg-luxury-black rounded-2xl'} p-6 text-center border border-luxury-gold/30`}
            >
              <p className="text-lg font-bold text-luxury-gray-light mb-2">Diferencia</p>
              <p
                className={`text-4xl font-pop ${monthlyBalance.difference >= 0 ? 'text-luxury-gold' : 'text-luxury-gray-light'}`}
              >
                {monthlyBalance.difference >= 0 ? '+' : ''}
                {formatMinutes(monthlyBalance.difference)}
              </p>
              <div className="mt-2 flex items-center justify-center gap-2">
                {monthlyBalance.difference >= 0 ? (
                  <>
                    <TrendingUp className="w-6 h-6 text-luxury-gold" />
                    <span className="text-lg font-bold text-luxury-gold">A favor</span>
                  </>
                ) : (
                  <>
                    <TrendingDown className="w-6 h-6 text-luxury-gray-light" />
                    <span className="text-lg font-bold text-luxury-gray-light">En contra</span>
                  </>
                )}
              </div>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="bg-luxury-black rounded-2xl p-6 text-center">
              <p className="text-lg font-bold text-luxury-gray-light mb-2">Minutos descontados</p>
              <p className="text-4xl font-pop text-luxury-gold-dark">
                {formatTotalMinutes(monthlyBalance.discountedMinutes)}
              </p>
            </div>
            <div className="bg-luxury-black rounded-2xl p-6 text-center">
              <p className="text-lg font-bold text-luxury-gray-light mb-2">
                Total trabajado este mes ({monthLabel})
              </p>
              <p className="text-4xl font-pop text-luxury-gold-dark">{monthlyBalance.nominal}h</p>
            </div>
            <div className="bg-luxury-gold/10 rounded-2xl p-6 text-center border border-luxury-gold/30">
              <p className="text-lg font-bold text-luxury-gray-light mb-2">
                A cuenta aplicada en {monthLabel}
              </p>
              <p className="text-4xl font-pop text-luxury-gold">
                ${monthlyBalance.carryoverConsumed.toLocaleString()}
              </p>
            </div>
          </div>
          <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="text-center bg-luxury-black rounded-2xl p-4 border border-luxury-gray/30">
              <p className="text-lg font-bold text-luxury-gray-light">Bruto del mes</p>
              <p className="text-5xl font-pop text-luxury-gold">
                ${monthlyBalance.expectedAmount.toLocaleString()}
              </p>
            </div>
            <div className="text-center bg-luxury-black rounded-2xl p-4 border border-luxury-gray/30">
              <p className="text-lg font-bold text-luxury-gray-light">Total a cobrar en {monthLabel}</p>
              <p className="text-5xl font-pop text-luxury-gold">
                ${monthlyBalance.adjustedAmount.toLocaleString()}
              </p>
            </div>
            <div className="text-center bg-luxury-gold/10 rounded-2xl p-4 border border-luxury-gold/30">
              <p className="text-lg font-bold text-luxury-gray-light">Total pagado en {monthLabel}</p>
              <p className="text-5xl font-pop text-luxury-gold">
                ${monthlyBalance.paidAmount.toLocaleString()}
              </p>
            </div>
          </div>
          <div className="mt-6">
            <div className="text-center bg-luxury-gold/10 rounded-2xl p-4 border border-luxury-gold/30">
              <p className="text-lg font-bold text-luxury-gray-light">Bonos viernes en {monthLabel}</p>
              <p className="text-5xl font-pop text-luxury-gold">
                ${monthlyBalance.bonusAmount.toLocaleString()}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-luxury-black-light rounded-3xl shadow-2xl p-6 md:p-8">
          <h2 className="text-3xl font-pop text-luxury-gold mb-6 text-center">ðŸ“‹ Historial</h2>
          <div className="space-y-3 max-h-96 overflow-y-auto">
            {runningEntries.length === 0 ? (
              <p className="text-center text-luxury-gray text-lg">No hay registros aÃºn</p>
            ) : (
              runningEntries
                .slice()
                .sort((a, b) => new Date(b.date) - new Date(a.date))
                .map((entry) => (
                  <div
                    key={entry.date}
                    className={`bg-gradient-to-r ${entry.date === currentDate ? 'from-luxury-gold/20 to-luxury-gold-dark/20' : 'from-luxury-black to-luxury-black-light'} rounded-xl p-4 flex items-center justify-between border ${entry.date === currentDate ? 'border-luxury-gold/50' : 'border-luxury-gray/30'}`}
                  >
                    <div className="flex items-center gap-4">
                      <Calendar className="w-5 h-5 text-luxury-gold" />
                      <span className="font-bold text-lg text-luxury-gray-light">{entry.date}</span>
                    </div>
                    <div className="flex items-center gap-6">
                      <div className="text-center">
                        <p className="text-sm font-bold text-luxury-gray">Entrada</p>
                        <p className="text-xl font-bold text-luxury-gold">{entry.clockIn || '--:--'}</p>
                      </div>
                      <div className="text-center">
                        <p className="text-sm font-bold text-luxury-gray">Salida</p>
                        <p className="text-xl font-bold text-luxury-gold">{entry.clockOut || '--:--'}</p>
                      </div>
                      {entry.clockIn && entry.clockOut && (
                        <>
                          <div className="text-center">
                            <p className="text-sm font-bold text-luxury-gray">Horas</p>
                            <p className="text-xl font-bold text-luxury-gold-dark">{entry.nominalHours}h</p>
                          </div>
                          <div className="text-center">
                            <p className="text-sm font-bold text-luxury-gray">Desc.</p>
                            <p className="text-xl font-bold text-luxury-gray-light">{entry.discountedMinutes}m</p>
                          </div>
                          <div className="text-center">
                            <p className="text-sm font-bold text-luxury-gray">Bruto</p>
                            <p className="text-xl font-bold text-luxury-gold">
                              ${entry.expectedAmount.toLocaleString()}
                            </p>
                          </div>
                          <div className="text-center">
                            <p className="text-sm font-bold text-luxury-gray">Bono</p>
                            <p className="text-xl font-bold text-luxury-gold">
                              ${entry.bonusAmount.toLocaleString()}
                            </p>
                          </div>
                          <div className="text-center">
                            <p className="text-sm font-bold text-luxury-gray">A cobrar</p>
                            <p className="text-xl font-bold text-luxury-gold">
                              ${entry.amountAfterCarryover.toLocaleString()}
                            </p>
                          </div>
                          <div className="text-center">
                            <p className="text-sm font-bold text-luxury-gray">Pagado</p>
                            <p className="text-xl font-bold text-luxury-gold">
                              ${entry.paidAmount.toLocaleString()}
                            </p>
                          </div>
                          <div className="text-center">
                            <p className="text-sm font-bold text-luxury-gray">A cuenta</p>
                            <p className="text-xl font-bold text-luxury-gold-dark">
                              ${entry.carryoverAfter.toLocaleString()}
                            </p>
                          </div>
                        </>
                      )}
                    </div>
                  </div>
                ))
            )}
          </div>
        </div>

        <div className="text-center mt-8 text-luxury-gold font-bold">
          <p>Reloj actual: {currentTime.toLocaleTimeString()}</p>
        </div>
      </div>
    </div>
  )
}

export default App
