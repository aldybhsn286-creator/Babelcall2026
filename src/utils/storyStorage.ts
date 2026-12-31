// Local storage helper for 24h WhatsApp-style Stories & Statuses (real user stories only — zero sample data)

export interface StoryViewerDetail {
  uid: string;
  name: string;
  viewedAt: number;
}

export interface StoryRecord {
  id: string;
  ownerUid: string;
  ownerName: string;
  ownerAvatar?: string;
  mediaUrl: string;
  mediaType: 'image' | 'video';
  caption: string;
  createdAt: number;
  expiresAt: number;
  viewers: string[];
  viewerDetails?: StoryViewerDetail[];
}

const STORAGE_KEY = 'babelcall_stories_v1';

function isMockStory(story: StoryRecord): boolean {
  return (
    !story ||
    typeof story.id !== 'string' ||
    story.id.startsWith('story_mock_') ||
    (typeof story.ownerUid === 'string' && story.ownerUid.startsWith('uid_m'))
  );
}

export function loadStories(): StoryRecord[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const arr = JSON.parse(raw) as StoryRecord[];
    if (!Array.isArray(arr)) return [];
    const now = Date.now();
    const valid = arr.filter((s) => !isMockStory(s) && s.expiresAt > now);
    if (valid.length !== arr.length) {
      saveStories(valid);
    }
    return valid;
  } catch {
    return [];
  }
}

export function saveStories(stories: StoryRecord[]) {
  try {
    const cleaned = stories.filter((s) => !isMockStory(s));
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cleaned));
  } catch {
    // Ignore storage quota errors
  }
}

export function addStory(
  story: Omit<StoryRecord, 'id' | 'createdAt' | 'expiresAt' | 'viewers' | 'viewerDetails'>
): StoryRecord {
  const now = Date.now();
  const newStory: StoryRecord = {
    ...story,
    id: `story_${now}_${Math.random().toString(36).slice(2, 6)}`,
    createdAt: now,
    expiresAt: now + 24 * 3600 * 1000,
    viewers: [],
    viewerDetails: [],
  };
  const current = loadStories();
  const next = [newStory, ...current];
  saveStories(next);
  return newStory;
}

export function deleteStory(storyId: string): StoryRecord[] {
  const current = loadStories();
  const next = current.filter((s) => s.id !== storyId);
  saveStories(next);
  return next;
}

export function markStoryViewed(storyId: string, viewerUid: string, viewerName = 'User') {
  const stories = loadStories();
  let updated = false;
  const next = stories.map((s) => {
    if (s.id === storyId && s.ownerUid !== viewerUid && !s.viewers.includes(viewerUid)) {
      updated = true;
      const prevDetails = Array.isArray(s.viewerDetails) ? s.viewerDetails : [];
      return {
        ...s,
        viewers: [...s.viewers, viewerUid],
        viewerDetails: [...prevDetails, { uid: viewerUid, name: viewerName, viewedAt: Date.now() }],
      };
    }
    return s;
  });
  if (updated) saveStories(next);
}

export function hasUnseenStory(ownerUid: string, myUid: string, list?: StoryRecord[]): boolean {
  const stories = list ?? loadStories();
  const userStories = stories.filter((s) => s.ownerUid === ownerUid);
  if (userStories.length === 0) return false;
  if (ownerUid === myUid) return false;
  return userStories.some((s) => !s.viewers.includes(myUid));
}
