import { createContext, useContext } from 'react'

export const FeedbackContext = createContext(null)
export const SessionContext = createContext(null)

/** `toast(message, 'success' | 'error')` and `await confirm({ title, body, action, danger })`. */
export const useFeedback = () => useContext(FeedbackContext)

/** Signed-in user, `can(permission)`, menu `counters` and `refreshCounters()`. */
export const useSession = () => useContext(SessionContext)
