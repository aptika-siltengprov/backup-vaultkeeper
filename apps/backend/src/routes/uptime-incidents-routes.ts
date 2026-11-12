import { Router } from 'express'
import { wrap } from '../utils/wrap.js'
import { requireAuth } from '../services/auth-service.js'
import { parseOrThrow, parseId } from '../utils/validation.js'
import { AppError } from '../utils/app-error.js'
import {
  createIncidentSchema,
  addIncidentNoteSchema,
  resolveIncidentSchema,
  IncidentStatus,
} from '../types/uptime-schemas.js'
import {
  createManualIncident,
  getIncidentById,
  listIncidents,
  addIncidentNote,
  resolveIncident,
} from '../services/uptime-incidents-service.js'

export const uptimeIncidentsRouter = Router()

uptimeIncidentsRouter.use(requireAuth)

// List and filter incidents
uptimeIncidentsRouter.get(
  '/incidents',
  wrap((req, res) => {
    const { status, monitorId, projectId } = req.query

    let validStatus: IncidentStatus | undefined
    if (typeof status === 'string') {
      const parsed = IncidentStatus.safeParse(status)
      if (!parsed.success) {
        throw new AppError(`Invalid status '${status}'. Must be 'open' or 'resolved'`, 400)
      }
      validStatus = parsed.data
    }

    const incidents = listIncidents({
      status: validStatus,
      monitorId: typeof monitorId === 'string' ? parseId(monitorId, 'Monitor ID') : undefined,
      projectId: typeof projectId === 'string' ? parseId(projectId, 'Project ID') : undefined,
    })

    res.json(incidents)
  }),
)

// Create manual incident
uptimeIncidentsRouter.post(
  '/incidents',
  wrap((req, res) => {
    const input = parseOrThrow(createIncidentSchema, req.body)
    const incident = createManualIncident(input)
    res.status(201).json(incident)
  }),
)

// Get single incident with chronological events
uptimeIncidentsRouter.get(
  '/incidents/:incidentId',
  wrap((req, res) => {
    const incidentId = parseId(req.params.incidentId, 'Incident ID')
    const incident = getIncidentById(incidentId)
    res.json(incident)
  }),
)

// Add note to incident timeline
uptimeIncidentsRouter.post(
  '/incidents/:incidentId/notes',
  wrap((req, res) => {
    const incidentId = parseId(req.params.incidentId, 'Incident ID')
    const input = parseOrThrow(addIncidentNoteSchema, req.body)
    const event = addIncidentNote(incidentId, input)
    res.status(201).json(event)
  }),
)

// Resolve incident
uptimeIncidentsRouter.post(
  '/incidents/:incidentId/resolve',
  wrap((req, res) => {
    const incidentId = parseId(req.params.incidentId, 'Incident ID')
    const input = parseOrThrow(resolveIncidentSchema, req.body)
    const incident = resolveIncident(incidentId, input)
    res.json(incident)
  }),
)
