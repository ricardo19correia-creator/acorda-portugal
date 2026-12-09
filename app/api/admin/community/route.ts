import { NextResponse } from 'next/server'
import { verifyAdminRequest } from '@/lib/admin-auth'
import { getAdminFirestore } from '@/lib/firebase-admin'
import type { Firestore, DocumentReference, DocumentSnapshot, Transaction } from 'firebase-admin/firestore'

export const dynamic = 'force-dynamic'
const headers = { 'Cache-Control': 'private, no-store, max-age=0', Vary: 'Authorization' }
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers })
const validId = (id: unknown): id is string => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id)
const text = (value: unknown, length = 4000) => typeof value === 'string' ? value.slice(0, length) : ''
const date = (value: any) => typeof value === 'string' || typeof value === 'number' ? value : typeof value?.toMillis === 'function' ? value.toMillis() : null
const statusOf = (value: unknown) => ['published', 'hidden', 'removed'].includes(String(value)) ? String(value) : 'unknown'
const contentOf = (d: FirebaseFirestore.QueryDocumentSnapshot) => {
  const x = d.data()
  return { userId: text(x.userId, 128), authorName: text(x.authorName, 100), authorAvatar: text(x.authorAvatar, 2000),
    message: text(x.message), createdAt: date(x.createdAt), updatedAt: date(x.updatedAt),
    status: statusOf(x.status), isEdited: x.isEdited === true }
}
export async function GET(req: Request) {
  const a = await verifyAdminRequest(req)
  if (!a.authorized || !a.adminUser) return json({ error: a.error }, a.status)
  try {
    const db: Firestore = getAdminFirestore()
    const tab = new URL(req.url).searchParams.get('tab') || 'posts'
    if (tab === 'posts') {
      const snap = await db.collection('community_posts').orderBy('createdAt', 'desc').limit(200).get()
      return json({ success: true, posts: snap.docs.map(d => ({ ...contentOf(d), postId: d.id,
        category: text(d.get('category'), 50), likesCount: d.get('likesCount') ?? 0, commentsCount: d.get('commentsCount') ?? 0 })) })
    }
    if (tab === 'reports') {
      const snap = await db.collection('community_reports').orderBy('createdAt', 'desc').limit(200).get()
      return json({ success: true, reports: snap.docs.map(d => {
        const x = d.data()
        return { reportId: d.id, reporterId: text(x.reporterId,128), reporterName: text(x.reporterName,100),
          targetType: text(x.targetType,20), targetId: text(x.targetId,128), postId: text(x.postId,128),
          targetContent: text(x.targetContent), targetAuthorName: text(x.targetAuthorName,100),
          reason: text(x.reason,500), createdAt: date(x.createdAt), status: text(x.status,30) }
      }) })
    }
    if (tab === 'comments') {
      // Read only comments belonging to this game's community posts. No other comments collections.
      const parents = await db.collection('community_posts').orderBy('createdAt', 'desc').limit(30).get()
      const groups = await Promise.all(parents.docs.map(async p => {
        const snap = await p.ref.collection('comments').orderBy('createdAt','desc').limit(20).get()
        return snap.docs.map(d => ({ ...contentOf(d), commentId: d.id, postId: p.id }))
      }))
      const comments = groups.flat().sort((x,y) => (new Date(y.createdAt ?? 0).getTime() || 0) - (new Date(x.createdAt ?? 0).getTime() || 0)).slice(0,200)
      return json({ success: true, comments, scope: 'Até 200 comentários das 30 publicações mais recentes.' })
    }
    return json({ error: 'Separador inválido.' }, 400)
  } catch {
    return json({ error: 'Não foi possível consultar a comunidade.' }, 503)
  }
}
export async function POST(req: Request) {
  const a = await verifyAdminRequest(req)
  if (!a.authorized || !a.adminUser) return json({ error: a.error }, a.status)
  try {
    const body = await req.json().catch(() => null)
    if (!body || !validId(body.id)) return json({ error: 'Identificador inválido.' }, 400)
    const { action, id, postId, status } = body
    const db: Firestore = getAdminFirestore()
    const audit = db.collection('adminAuditLogs').doc()
    const moderation = ['published','hidden','removed'].includes(status)
    if (!['post','comment','report','report_target'].includes(action) ||
      ((action === 'post' || action === 'comment') && !moderation) ||
      (action === 'comment' && !validId(postId)) ||
      (action === 'report' && !['resolved','dismissed'].includes(status)) ||
      (action === 'report_target' && !['hidden','removed'].includes(status))) return json({ error: 'Ação inválida.' },400)
    const result = await db.runTransaction(async (tx: Transaction) => {
      const now = new Date().toISOString()
      let target: DocumentReference
      if (action === 'post') target = db.collection('community_posts').doc(id)
      else if (action === 'comment') target = db.collection('community_posts').doc(postId).collection('comments').doc(id)
      else target = db.collection('community_reports').doc(id)
      const before: DocumentSnapshot = await tx.get(target)
      if (!before.exists) return 404
      let extra: DocumentReference | null = null
      if (action === 'report_target') {
        const report = before.data()
        if (!report || !validId(report.targetId)) return 400
        if (report.targetType === 'post') extra = db.collection('community_posts').doc(report.targetId)
        else if (report.targetType === 'comment' && validId(report.postId)) extra = db.collection('community_posts').doc(report.postId).collection('comments').doc(report.targetId)
        else return 400
        if (!(await tx.get(extra)).exists) return 404
      }
      if (extra) {
        tx.update(extra, { status, updatedAt: now, moderatedAt: now })
        tx.update(target, { status: 'resolved', reviewedAt: now })
      } else {
        tx.update(target, action === 'report' ? { status, reviewedAt: now } : { status, updatedAt: now, moderatedAt: now })
      }
      tx.create(audit, { id: audit.id, timestamp: now, adminUid: a.adminUser!.uid, adminEmail: a.adminUser!.email,
        action: 'COMMUNITY_' + action.toUpperCase(), entity: 'COMMUNITY', entityId: id,
        previousValue: { status: before.get('status') ?? null }, newValue: { status, target: extra?.path ?? target.path }, status: 'SUCCESS' })
      return 200
    })
    return result === 200 ? json({ success: true }) : json({ error: result === 404 ? 'Registo não encontrado.' : 'Ação inválida.' },result)
  } catch {
    return json({ error: 'Não foi possível moderar o conteúdo.' }, 500)
  }
}
