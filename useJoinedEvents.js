// hooks/useJoinedEvents.js
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import firestore from '@react-native-firebase/firestore';
import { authService, db, Collections } from '../config/firebase';

export const useJoinedEvents = () => {
  const [joinedEvents, setJoinedEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const unsubRef = useRef(null);

  const normalizeId = (obj) => obj?.id || obj?.postId || obj?.postID || null;

  const upsertById = (prev, item) => {
    const id = normalizeId(item);
    if (!id) return prev;

    const idx = prev.findIndex((x) => normalizeId(x) === id);
    if (idx === -1) return [item, ...prev];

    const copy = [...prev];
    copy[idx] = { ...copy[idx], ...item };
    return copy;
  };

  const mapPostToEvent = ({ postId, postData, joinedData, currentUid }) => {
    const createdAt =
      postData?.createdAt?.toDate?.() ||
      postData?.createdAt ||
      new Date();

    const joinedAt =
      joinedData?.joinedAt?.toDate?.() ||
      joinedData?.joinedAt ||
      createdAt;

    return {
      // normalize
      id: postId,
      postId: postId,

      // post fields
      title: postData?.title || '',
      description: postData?.description || '',
      category: postData?.category || 'other',
      location: postData?.location || postData?.address || '',
      district: postData?.district || '',
      date: postData?.date || '',
      time: postData?.time || '',
      participantLimit: postData?.participantLimit || 0,
      currentParticipants: postData?.currentParticipants || 0,
      participants: postData?.participants || [],
      userId: postData?.userId || null,
      author: postData?.author || '',
      authorAvatar: postData?.authorAvatar || '',

      // joinedEvents fields
      status: joinedData?.status || 'upcoming',
      joinedAt,
      createdAt,
      updatedAt: postData?.updatedAt?.toDate?.() || postData?.updatedAt || null,

      // helpful flags
      isOwner: postData?.userId === currentUid,
      isActive: postData?.isActive !== false,
    };
  };

  const fetchPostsByIdsBatched = async (postIds) => {
    const chunks = [];
    for (let i = 0; i < postIds.length; i += 10) chunks.push(postIds.slice(i, i + 10));

    const postsMap = {};
    for (const batch of chunks) {
      const snap = await db
        .collection(Collections.POSTS)
        .where(firestore.FieldPath.documentId(), 'in', batch)
        .get();

      snap.docs.forEach((d) => {
        postsMap[d.id] = d.data();
      });
    }
    return postsMap;
  };

    const subscribeJoinedEvents = useCallback(() => {
        const user = authService.currentUser;
        if (!user) {
          setJoinedEvents([]);
          setLoading(false);
          return () => {};
        }

        setLoading(true);

        const q = db
          .collection(Collections.JOINED_EVENTS)
          .where('userId', '==', user.uid)
          .orderBy('joinedAt', 'desc');

        const unsubscribe = q.onSnapshot(
          async (snapshot) => {
            try {
              if (snapshot.empty) {
                setJoinedEvents([]);
                setLoading(false);
                return;
              }

              // joinedEvents docs -> postIds + joinedData map
              const joinedMap = {};
              const postIds = [];

              snapshot.docs.forEach((doc) => {
                const data = doc.data() || {};
                const postId = data.postId;
                if (!postId) return;

                joinedMap[postId] = data;
                postIds.push(postId);
              });

              if (postIds.length === 0) {
                setJoinedEvents([]);
                setLoading(false);
                return;
              }

              // fetch posts
              const postsMap = await fetchPostsByIdsBatched(postIds);

              // build events
              const events = postIds
                .map((postId) => {
                  const postData = postsMap[postId];
                  const joinedData = joinedMap[postId];

                  // 👇 DEĞİŞİKLİK BURADA: Post yoksa NULL döndür (Eskiden placeholder döndürüyorduk)
                  if (!postData) {
                    // İlan veritabanından silinmiş, bu yüzden listede göstermiyoruz.
                    // İstersen burada joinedEvents kaydını da sessizce silebilirsin.
                    return null;
                  }

                  return mapPostToEvent({
                    postId,
                    postData,
                    joinedData,
                    currentUid: user.uid,
                  });
                })
                // 👇 DEĞİŞİKLİK BURADA: null olanları (silinmiş ilanları) listeden temizle
                .filter(event => event !== null)
                .sort((a, b) => {
                  const tA = (a.updatedAt || a.joinedAt || a.createdAt || new Date()).getTime
                    ? (a.updatedAt || a.joinedAt || a.createdAt).getTime()
                    : new Date(a.updatedAt || a.joinedAt || a.createdAt).getTime();

                  const tB = (b.updatedAt || b.joinedAt || b.createdAt || new Date()).getTime
                    ? (b.updatedAt || b.joinedAt || b.createdAt).getTime()
                    : new Date(b.updatedAt || b.joinedAt || b.createdAt).getTime();

                  return tB - tA;
                });

              setJoinedEvents(events);
            } catch (e) {
              console.error('[useJoinedEvents] snapshot processing error:', e);
            } finally {
              setLoading(false);
            }
          },
          (err) => {
            console.error('[useJoinedEvents] onSnapshot error:', err);
            setLoading(false);
          }
        );

        return unsubscribe;
      }, []);
  useEffect(() => {
    // clean previous
    if (unsubRef.current) {
      unsubRef.current();
      unsubRef.current = null;
    }

    unsubRef.current = subscribeJoinedEvents();

    return () => {
      if (unsubRef.current) {
        unsubRef.current();
        unsubRef.current = null;
      }
    };
  }, [subscribeJoinedEvents]);

  // ✅ Kendi ilanların da dahil: engel yok
  const addJoinedEvent = useCallback((event) => {
    const id = normalizeId(event);
    if (!id) return;

    const normalized = {
      ...event,
      id,
      postId: id,
    };

    setJoinedEvents((prev) => upsertById(prev, normalized));
  }, []);

  const removeJoinedEvent = useCallback((eventId) => {
    if (!eventId) return;
    setJoinedEvents((prev) => prev.filter((e) => normalizeId(e) !== eventId));
  }, []);

  const getEventsByStatus = useCallback(
    (status) => joinedEvents.filter((e) => e.status === status),
    [joinedEvents]
  );

  const counts = useMemo(() => {
    const c = { upcoming: 0, completed: 0, cancelled: 0 };
    joinedEvents.forEach((e) => {
      if (c[e.status] !== undefined) c[e.status] += 1;
    });
    return c;
  }, [joinedEvents]);

  return {
    joinedEvents,
    loading,
    counts,
    addJoinedEvent,
    removeJoinedEvent,
    getEventsByStatus,
  };
};
