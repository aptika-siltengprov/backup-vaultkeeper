import { Router } from 'express'
import { requireAuth } from '../../platform/index.js'
import { wrap } from '../../utils/wrap.js'
import { parseId, parseOrThrow } from '../../utils/validation.js'
import { createGitCredentialSchema, updateGitCredentialSchema } from './git-credentials.schemas.js'
import {
  createGitCredential,
  deleteGitCredential,
  getGitCredentialById,
  listGitCredentials,
  updateGitCredential,
} from './git-credentials.store.js'

export const gitCredentialsRouter = Router()

gitCredentialsRouter.use(requireAuth)

gitCredentialsRouter.get(
  '/',
  wrap((_req, res) => {
    res.json(listGitCredentials())
  }),
)

gitCredentialsRouter.get(
  '/:credentialId',
  wrap((req, res) => {
    const credentialId = parseId(req.params.credentialId, 'Git Credential ID')
    res.json(getGitCredentialById(credentialId))
  }),
)

gitCredentialsRouter.post(
  '/',
  wrap((req, res) => {
    const input = parseOrThrow(createGitCredentialSchema, req.body)
    res.status(201).json(createGitCredential(input))
  }),
)

gitCredentialsRouter.put(
  '/:credentialId',
  wrap((req, res) => {
    const credentialId = parseId(req.params.credentialId, 'Git Credential ID')
    const input = parseOrThrow(updateGitCredentialSchema, req.body)
    res.json(updateGitCredential(credentialId, input))
  }),
)

gitCredentialsRouter.delete(
  '/:credentialId',
  wrap((req, res) => {
    const credentialId = parseId(req.params.credentialId, 'Git Credential ID')
    deleteGitCredential(credentialId)
    res.json({ message: 'Git credential deleted successfully' })
  }),
)
