import React, { useState } from 'react';
import { 
  View, 
  Text, 
  TextInput, 
  TouchableOpacity, 
  ScrollView,
  FlatList,
  StyleSheet,
  Alert,
  Modal
} from 'react-native';

// Components
import { PostCard } from '../components/posts/PostCard';
import { SkeletonCard } from '../components/common/SkeletonCard';
import { JoinedEventsScreen } from '../components/events/JoinedEventsScreen';
import { ProfileScreen } from '../components/profile/ProfileScreen';
import { CafesScreen } from '../components/cafes/CafesScreen';
import { useMyPosts } from '../hooks/useMyPosts';
import { ChatsListScreen } from '../components/chat/ChatsListScreen';
import { usePostSpamPrevention } from '../hooks/usePostSpamPrevention';

// Modals
import { CreatePostModal } from '../modals/CreatePostModal';
import { FilterModal } from '../modals/FilterModal';
import { EditProfileModal } from '../modals/EditProfileModal';
import { ChatScreen } from './ChatScreen'; 

// Navigation
import { BottomNavigation } from '../navigation/BottomNavigation';

// Utils
import { CATEGORIES } from '../utils/constants';
import { applyFilters } from '../utils/helpers';
import { colors } from '../styles/colors';

export const MainScreen = ({
  // User & Auth
  user,
  isAuthenticated,
  isGuestMode,
  onLogout,
  onSaveProfile,
  
  // Posts
  posts,
  isLoading,
  userJoinedPostIds,
  onCreatePost,
  onJoinPost,
  
  // Events
  joinedEvents,
  onLeaveEvent,
  getEventsByStatus,
  
  // Navigation
  setIsGuestMode, 
  setCurrentScreen,
  
  // Toast
  showToast
}) => {
  // Hooks
  const { myPosts, loading: myPostsLoading, deleteMyPost, updateMyPost } = useMyPosts();
  const { 
    canPost, 
    remainingTime, 
    isChecking, 
    recordPost, 
    formatRemainingTime 
  } = usePostSpamPrevention();
  
  // States
  const [activeMainTab, setActiveMainTab] = useState('home');
  const [activeTab, setActiveTab] = useState('home');
  const [searchText, setSearchText] = useState('');
  const [isJoining, setIsJoining] = useState(null);
  const [selectedChatPost, setSelectedChatPost] = useState(null);
  const [filters, setFilters] = useState({
    urgent: false,
    today: false,
    location: '',
    availableSpots: false
  });

  // Modal states
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showFilterModal, setShowFilterModal] = useState(false);
  const [showEditProfileModal, setShowEditProfileModal] = useState(false);
  
  // Düzenleme state'i
  const [editingPost, setEditingPost] = useState(null);

  // İlan silme handler
  const handleDeleteMyPost = async (postId) => {
    const result = await deleteMyPost(postId);
    showToast(result.message, result.success ? 'success' : 'error');
  };

  // İlan düzenleme handler
  const handleEditMyPost = (post) => {
    setEditingPost(post);
    setShowCreateModal(true);
  };

  // Create/Update post handler
  const handleCreateOrUpdatePost = async (postId, postData) => {
    try {
      console.log('=== CREATE/UPDATE POST START ===');
      console.log('postId:', postId);
      console.log('postData:', JSON.stringify(postData, null, 2));

      if (postId) {
        // Düzenleme modu - spam kontrolü YOK
        console.log('Update mode - postId:', postId);
        const result = await updateMyPost(postId, postData);
        console.log('Update result:', result);
        showToast(result.message, result.success ? 'success' : 'error');
        setEditingPost(null);
      } else {
        // Yeni ilan - spam kontrolü VAR
        console.log('Create mode - checking spam prevention');
        
        if (!canPost) {
          throw new Error(`Spam önleme: ${formatRemainingTime()} sonra tekrar ilan oluşturabilirsiniz`);
        }

        console.log('Create mode - calling onCreatePost');
        const result = await onCreatePost(postData);
        console.log('Create result:', result);
        
        if (result?.success) {
          // Başarılı ilan oluşturma - süreyi kaydet
          await recordPost();
          showToast(result.message || 'İlan oluşturuldu', 'success');
        } else {
          showToast(result?.message || 'İlan oluşturulamadı', 'error');
        }
      }
      
      setShowCreateModal(false);
    } catch (error) {
      console.error('Create/Update error:', error);
      // Spam önleme mesajını özel olarak göster
      if (error.message && error.message.includes('Spam önleme')) {
        showToast(error.message, 'error');
      } else {
        showToast(error.message || 'Bir hata oluştu', 'error');
      }
    }
  };

  // Filtrelenmiş postları al
 const getFilteredPosts = () => {
  let filtered = activeTab === 'home' ? posts : posts.filter(post => post.category === activeTab);
  filtered = applyFilters(filtered, filters, searchText);
  
  // 🔥 Set ile duplicate kontrolü (performanslı)
  const seen = new Set();
  const uniqueFiltered = filtered.filter(post => {
    if (!post.id || seen.has(post.id)) {
      return false;
    }
    seen.add(post.id);
    return true;
  });
  
  return uniqueFiltered.sort((a, b) => {
    if (a.isUrgent && !b.isUrgent) return -1;
    if (!a.isUrgent && b.isUrgent) return 1;
    return 0;
  });
};
  // Join post handler
  const handleJoinPost = (postId) => {
    if (userJoinedPostIds.has(postId)) {
      showToast('Bu etkinliğe zaten katıldınız', 'info');
      return;
    }
    
    if (isJoining === postId) {
      return;
    }
    
    setIsJoining(postId);
    
    setTimeout(() => {
      onJoinPost(postId)
        .then((result) => {
          if (result && !result.success) {
            showToast(result.message, 'error');
          }
        })
        .catch((error) => {
          showToast(error.message || 'Bir hata oluştu', 'error');
        })
        .finally(() => {
          setIsJoining(null);
        });
    }, 600);
  };

  const handleOpenChat = (post) => {
    if (!isAuthenticated) {
      Alert.alert(
        'Giriş Gerekli',
        'Sohbete katılmak için giriş yapmalısınız.',
        [
          { text: 'İptal', style: 'cancel' },
          { 
            text: 'Giriş Yap', 
            onPress: () => {
              setIsGuestMode(false);
              setCurrentScreen('login');
            }
          }
        ]
      );
      return;
    }
    
    setSelectedChatPost(post);
    setActiveMainTab('chat');
  };

  // Save profile handler
  const handleSaveProfile = (updatedUser) => {
    onSaveProfile(updatedUser);
    setShowEditProfileModal(false);
  };

  // İlan Ver butonu handler
  const handleCreateButtonPress = () => {
    if (!isAuthenticated) {
      Alert.alert(
        'Giriş Gerekli',
        'İlan vermek için giriş yapmalısınız.',
        [
          { text: 'İptal', style: 'cancel' },
          { 
            text: 'Giriş Yap', 
            onPress: () => {
              setIsGuestMode(false);
              setCurrentScreen('login');
            }
          }
        ]
      );
      return;
    }

    if (!canPost) {
      showToast(
        `${formatRemainingTime()} sonra tekrar ilan oluşturabilirsiniz`,
        'error'
      );
      return;
    }
    
    setShowCreateModal(true);
  };

  // Guest mode için ekran
  const GuestLockedScreen = ({ icon, title, description }) => (
    <View style={styles.guestLockedContainer}>
      <View style={styles.guestLockedContent}>
        <Text style={styles.guestLockedIcon}>{icon}</Text>
        <Text style={styles.guestLockedTitle}>{title}</Text>
        <Text style={styles.guestLockedDescription}>{description}</Text>
        <TouchableOpacity
          style={styles.guestLockedButton}
          onPress={() => {
            setIsGuestMode(false);
            setCurrentScreen('login');
          }}
        >
          <Text style={styles.guestLockedButtonText}>Giriş Yap</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  // Ana içerik render
  const renderMainContent = () => {
    switch(activeMainTab) {
      case 'joined':
        if (isGuestMode) {
          return (
            <GuestLockedScreen
              icon="📅"
              title="Etkinlikleriniz"
              description="Katıldığınız etkinlikleri görmek için giriş yapmalısınız."
            />
          );
        }
        return (
          <JoinedEventsScreen 
            events={joinedEvents}
            onLeave={onLeaveEvent}
            myPosts={myPosts}
            myPostsLoading={myPostsLoading}
            onDeleteMyPost={handleDeleteMyPost}
            onEditMyPost={handleEditMyPost}
          />
        );

      case 'home':
        return (
          <>
            <View style={styles.searchContainer}>
              <TextInput
                style={styles.searchInput}
                value={searchText}
                onChangeText={setSearchText}
                placeholder="Etkinlik, konum ara..."
                placeholderTextColor="#999"
              />
            </View>

            {(filters.urgent || filters.today || filters.location || filters.availableSpots) && (
              <ScrollView 
                horizontal 
                style={styles.activeFilters} 
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.activeFiltersContent}
              >
                {filters.urgent && (
                  <View style={styles.activeFilter}>
                    <Text style={styles.activeFilterText}>🚨 Acil</Text>
                  </View>
                )}
                {filters.today && (
                  <View style={styles.activeFilter}>
                    <Text style={styles.activeFilterText}>📅 Bugün</Text>
                  </View>
                )}
                {filters.location && (
                  <View style={styles.activeFilter}>
                    <Text style={styles.activeFilterText}>📍 {filters.location}</Text>
                  </View>
                )}
                {filters.availableSpots && (
                  <View style={styles.activeFilter}>
                    <Text style={styles.activeFilterText}>🔓 Yer Var</Text>
                  </View>
                )}
              </ScrollView>
            )}

            <View style={styles.tabsWrapper}>
              <ScrollView 
                horizontal 
                showsHorizontalScrollIndicator={false} 
                style={styles.tabContainer}
                contentContainerStyle={styles.tabContent}
              >
                <TouchableOpacity
                  style={[styles.tab, activeTab === 'home' && styles.activeTab]}
                  onPress={() => setActiveTab('home')}
                >
                  <Text style={[styles.tabText, activeTab === 'home' && styles.activeTabText]}>
                    🏠 Tümü
                  </Text>
                  <Text style={styles.tabCount}>({posts.length})</Text>
                </TouchableOpacity>
                
                {Object.entries(CATEGORIES).map(([key, category]) => {
                  const count = posts.filter(post => post.category === key).length;
                  return (
                    <TouchableOpacity
                      key={key}
                      style={[styles.tab, activeTab === key && styles.activeTab]}
                      onPress={() => setActiveTab(key)}
                    >
                      <Text style={[styles.tabText, activeTab === key && styles.activeTabText]}>
                        {category.icon} {category.name}
                      </Text>
                      <Text style={styles.tabCount}>({count})</Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>

            {isLoading ? (
              <ScrollView contentContainerStyle={styles.postsList}>
                {[1, 2, 3].map((item) => (
                  <SkeletonCard key={item} />
                ))}
              </ScrollView>
            ) : (
              <FlatList
  data={getFilteredPosts()}
  keyExtractor={(item, index) => item.id || `post-fallback-${index}`}
  renderItem={({ item }) => (
                  <PostCard 
                    item={item} 
                    onJoin={handleJoinPost}
                    onOpenChat={handleOpenChat}
                    onLeave={(postId) => {
                      Alert.alert(
                        'Etkinlikten Çık',
                        'Bu etkinlikten çıkmak istediğinizden emin misiniz?',
                        [
                          { text: 'İptal', style: 'cancel' },
                          { 
                            text: 'Çık', 
                            style: 'destructive',
                            onPress: () => onLeaveEvent(postId)
                          }
                        ]
                      );
                    }}
                    isJoining={isJoining}
                    isAuthenticated={isAuthenticated}
                    currentUser={user}
                    userJoinedPostIds={userJoinedPostIds}
                  />
                )}
                contentContainerStyle={styles.postsList}
                showsVerticalScrollIndicator={false}
                ListEmptyComponent={
                  <View style={styles.emptyState}>
                    <Text style={styles.emptyStateText}>🔍</Text>
                    <Text style={styles.emptyStateTitle}>Hiç etkinlik bulunamadı</Text>
                    <Text style={styles.emptyStateSubtitle}>
                      Filtreleri değiştirmeyi deneyin veya yeni ilan oluşturun
                    </Text>
                  </View>
                }
              />
            )}
          </>
        );

      case 'cafes':
        if (isGuestMode) {
          return (
            <GuestLockedScreen
              icon="☕"
              title="Anlaşmalı Mekanlar"
              description="İndirimli mekanları görmek için giriş yapmalısınız."
            />
          );
        }
        return <CafesScreen />;

      case 'chat':
        if (isGuestMode) {
          return (
            <GuestLockedScreen
              icon="💬"
              title="Sohbetler"
              description="Katıldığınız etkinliklerin sohbetlerini görmek için giriş yapmalısınız."
            />
          );
        }
        
        if (selectedChatPost) {
          return (
            <ChatScreen
              post={selectedChatPost}
              currentUser={user}
              showToast={showToast}
              onClose={() => setSelectedChatPost(null)}
            />
          );
        }
        
        return (
          <ChatsListScreen 
            joinedEvents={joinedEvents} 
            onOpenChat={handleOpenChat}
            currentUser={user}
          />
        );

      case 'profile':
        if (isGuestMode) {
          return (
            <GuestLockedScreen
              icon="👤"
              title="Profil"
              description="Profilinizi görüntülemek ve düzenlemek için giriş yapmalısınız."
            />
          );
        }
        return (
          <ProfileScreen
            user={user}
            onEdit={() => setShowEditProfileModal(true)}
            onLogout={onLogout}
          />
        );

      default:
        return null;
    }
  };

  const getHeaderTitle = () => {
    switch(activeMainTab) {
      case 'home': return 'Buluşma';
      case 'cafes': return 'Anlaşmalı Mekanlar';
      case 'chat': return 'Sohbetler';
      case 'joined': return 'Etkinliklerim';
      case 'profile': return 'Profilim';
      default: return 'Buluşma';
    }
  };

  const getHeaderSubtitle = () => {
    switch(activeMainTab) {
      case 'home': return 'Etkinlik bul, arkadaş edin';
      case 'cafes': return 'İndirimli mekanlar';
      case 'joined': return 'Katıldığım etkinlikler';
      case 'chat': return 'Aktif sohbetlerim';
      case 'profile': return 'Profil bilgilerim';
      default: return 'Etkinlik bul, arkadaş edin';
    }
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>{getHeaderTitle()}</Text>
          <Text style={styles.headerSubtitle}>{getHeaderSubtitle()}</Text>
        </View>
        {activeMainTab === 'home' && (
          <View style={styles.headerActions}>
            <TouchableOpacity
              style={styles.filterButton}
              onPress={() => setShowFilterModal(true)}
            >
              <Text style={styles.filterIcon}>🔎</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[
                styles.createButton,
                !canPost && styles.createButtonLocked
              ]}
              onPress={handleCreateButtonPress}
              disabled={isChecking}
            >
              {!canPost ? (
                <View style={styles.createButtonContent}>
                  <Text style={styles.lockIcon}>🔒</Text>
                  <Text style={styles.createButtonText}>
                    {formatRemainingTime()}
                  </Text>
                </View>
              ) : (
                <Text style={styles.createButtonText}>+ İlan Ver</Text>
              )}
            </TouchableOpacity>
          </View>
        )}
      </View>

      {renderMainContent()}

      <BottomNavigation 
        activeTab={activeMainTab}
        onTabChange={setActiveMainTab}
        isAuthenticated={isAuthenticated}
        setIsGuestMode={setIsGuestMode}
        setCurrentScreen={setCurrentScreen}
      />

      {/* Modals */}
      <CreatePostModal
        visible={showCreateModal}
        onClose={() => {
          setShowCreateModal(false);
          setEditingPost(null);
        }}
        onSubmit={handleCreateOrUpdatePost}
        editingPost={editingPost}
      />

      <FilterModal
        visible={showFilterModal}
        onClose={() => setShowFilterModal(false)}
        filters={filters}
        onFilterChange={setFilters}
      />

      <EditProfileModal
        visible={showEditProfileModal}
        onClose={() => setShowEditProfileModal(false)}
        user={user}
        onSave={handleSaveProfile}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 16,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.dark,
  },
  headerSubtitle: {
    fontSize: 14,
    color: colors.gray,
    marginTop: 2,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  filterButton: {
    padding: 8,
    marginRight: 8,
    backgroundColor: '#f5f5f5',
    borderRadius: 20,
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterIcon: {
    fontSize: 16,
  },
  createButton: {
    backgroundColor: colors.primary,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 25,
    minWidth: 110,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  createButtonLocked: {
    backgroundColor: '#ff6b6b',
  },
  createButtonContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  lockIcon: {
    fontSize: 14,
  },
  createButtonText: {
    color: colors.white,
    fontWeight: '600',
    fontSize: 15,
  },
  searchContainer: {
    paddingHorizontal: 20,
    paddingVertical: 12,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  searchInput: {
    backgroundColor: '#f5f5f5',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 25,
    fontSize: 16,
    color: '#333',
  },
  activeFilters: {
    paddingLeft: 20,
    paddingVertical: 6,
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    maxHeight: 40,
  },
  activeFiltersContent: {
    paddingRight: 20,
    gap: 8,
  },
  activeFilter: {
    backgroundColor: '#e3f2fd',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 12,
    marginRight: 6,
    height: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
  activeFilterText: {
    fontSize: 10,
    color: '#1976d2',
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 12,
  },
  tabsWrapper: {
    backgroundColor: colors.white,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tabContainer: {
    flexGrow: 0,
  },
  tabContent: {
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginHorizontal: 4,
    minWidth: 80,
    alignItems: 'center',
    justifyContent: 'center',
    borderBottomWidth: 3,
    borderBottomColor: 'transparent',
  },
  activeTab: {
    borderBottomColor: colors.primary,
  },
  tabText: {
    fontSize: 12,
    color: colors.gray,
    fontWeight: '600',
    textAlign: 'center',
    marginBottom: 2,
  },
  activeTabText: {
    color: colors.primary,
    fontWeight: '700',
  },
  tabCount: {
    fontSize: 10,
    color: colors.lightGray,
    fontWeight: '400',
  },
  postsList: {
    padding: 20,
    paddingBottom: 100,
  },
  emptyState: {
    alignItems: 'center',
    paddingVertical: 60,
  },
  emptyStateText: {
    fontSize: 48,
    marginBottom: 16,
  },
  emptyStateTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  emptyStateSubtitle: {
    fontSize: 14,
    color: colors.gray,
    textAlign: 'center',
    paddingHorizontal: 40,
  },
  guestLockedContainer: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 100,
  },
  guestLockedContent: {
    backgroundColor: colors.white,
    borderRadius: 20,
    padding: 40,
    alignItems: 'center',
    width: '100%',
    maxWidth: 400,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 8,
    elevation: 4,
  },
  guestLockedIcon: {
    fontSize: 64,
    marginBottom: 20,
  },
  guestLockedTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: colors.dark,
    marginBottom: 12,
    textAlign: 'center',
  },
  guestLockedDescription: {
    fontSize: 16,
    color: colors.gray,
    textAlign: 'center',
    lineHeight: 24,
    marginBottom: 24,
  },
  guestLockedButton: {
    width: '100%',
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  guestLockedButtonText: {
    color: colors.white,
    fontSize: 16,
    fontWeight: '700',
  },
});