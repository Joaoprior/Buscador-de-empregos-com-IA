import { Router } from 'express';
import { requireAuth } from '../../middleware/auth';
import { asyncHandler, uid } from '../../utils/http';
import { getProfile, profileSchema, saveProfile } from './profile.service';

const router = Router();
router.use(requireAuth);
router.get('/', asyncHandler(async (req, res) => res.json(await getProfile(uid(req)))));
router.put('/', asyncHandler(async (req, res) => {
  await saveProfile(uid(req), profileSchema.parse(req.body));
  res.json(await getProfile(uid(req)));
}));
export default router;
