"use client"

import { Bell } from "lucide-react"
import { useEffect, useState } from "react"
import { api, getToken } from "@/lib/api"

type Notice = {
  id: string
  title: string
  body: string
  read_at: string | null
}

export default function CustomerNotifications() {
  const [open, setOpen] = useState(false)
  const [items, setItems] = useState<Notice[]>([])
  const [unread, setUnread] = useState(0)
  const [ready, setReady] = useState(false)

  async function load() {
    if (!getToken()) {
      setItems([])
      setUnread(0)
      return
    }
    try {
      const res = await api("/notifications")
      setItems(res.data || [])
      setUnread(res.meta?.unread || 0)
    } catch {
      setItems([])
      setUnread(0)
    }
  }

  useEffect(() => {
    setReady(true)
    load()
    const refresh = () => load()
    window.addEventListener("aw-auth", refresh)
    return () => window.removeEventListener("aw-auth", refresh)
  }, [])

  if (!ready || !getToken()) return null

  const unreadItems = items.filter((item) => !item.read_at)

  return (
    <div className="relative">
      <button aria-label="Notifications" className="aw-header-icon relative" onClick={() => { setOpen(!open); load() }}>
        <Bell size={21} />
        {unread > 0 && <span className="aw-badge">{unread}</span>}
      </button>
      {open && (
        <div className="aw-notice-drop aw-origin-menu is-end">
          <div className="aw-notice-drop-head">
            <span>Notifications{unread > 0 ? ` · ${unread} new` : ""}</span>
            {unreadItems.length > 0 && <button type="button" onClick={async () => { await api("/notifications/read-all", { method: "POST" }); load() }}>Mark all read</button>}
          </div>
          {unreadItems.length === 0 && <p className="aw-notice-empty">No unread notifications.</p>}
          {unreadItems.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`aw-notice-item ${item.read_at ? "" : "is-unread"}`}
              onClick={async () => { await api(`/notifications/${item.id}/read`, { method: "POST" }); load() }}
            >
              <p>{item.title}</p>
              <span>{item.body}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
