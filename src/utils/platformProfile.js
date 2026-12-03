// Keep the complete platform registration beside this simulation's answers.
// Custom registration forms must not decide which platform fields survive.
export const PLATFORM_PROFILE_FIELDS = {
  name: 'Name', email: 'Email', studentId: 'Student ID', age: 'Age',
  gender: 'Gender', nationality: 'Nationality', country: 'Country',
  levelOfStudy: 'Level of Study', workExperience: 'Work Experience',
  occupation: 'Occupation', industry: 'Industry', englishFluency: 'English Fluency',
  createdAt: 'Registered At', updatedAt: 'Profile Updated At',
}

export function platformProfile(handoff) {
  if (!handoff?.profile) return null
  const out = { source: 'simulation-platform', sim: 'ideasearchlab', session: handoff.session || null }
  for (const key of Object.keys(PLATFORM_PROFILE_FIELDS)) {
    const value = handoff.profile[key]
    if (value != null && typeof value !== 'object') out[key] = String(value)
  }
  if (handoff.launchId) out.launchId = handoff.launchId
  if (handoff.uid) out.uid = handoff.uid
  return out
}

export function platformProfileColumns(profile) {
  return Object.fromEntries(Object.entries(PLATFORM_PROFILE_FIELDS)
    .map(([key, label]) => ['Platform ' + label, profile?.[key] ?? '']))
}
