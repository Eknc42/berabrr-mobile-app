import React, { useState, useEffect } from 'react';
import { SafeAreaView, StatusBar, View, Alert, StyleSheet, Platform, Text } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import 'react-native-gesture-handler';

// Components
import { Toast } from './components/common/Toast';
import { LoginScreen } from './components/auth/LoginScreen';
import { RegisterScreen } from './components/auth/RegisterScreen';
import { GuestPreviewScreen } from './components/onboarding/GuestPreviewScreen';
import { EnhancedOnboardingSlider } from './components/onboarding/EnhancedOnboardingSlider';
import { MainScreen } from './screens/MainScreen';
import { FirebaseLoadingScreen } from './components/common/FirebaseLoadingScreen';

// Hooks
import { useAuth } from './hooks/useAuth';
import { usePosts } from './hooks/usePosts';
import { useToast } from './hooks/useToast';
import { useJoinedEvents } from './hooks/useJoinedEvents';
import { colors } from './styles/colors';

const ONBOARDING_KEY = '@app_onboarding_completed';

export default function App() {

  // 1️⃣ TÜM STATE'LER EN ÜSTTE
  const [isFirstLaunch, setIsFirstLaunch] = useState(true);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [onboardingStep, setOnboardingStep] = useState(0);
  const [checkingOnboarding, setCheckingOnboarding] = useState(true);
  const [firebaseInitializing, setFirebaseInitializing] = useState(true);
  
  // 2️⃣ TÜM CUSTOM HOOKLAR
  const {
    isAuthenticated,
    isGuestMode,
    currentScreen,
    user,
    setIsGuestMode,
    setCurrentScreen,
    setUser,
    login,
    register,
    loading,
    logout
  } = useAuth();
  
  const {
    posts,
    isLoading,
    userJoinedPostIds,
    createPost,
    leavePost,
    joinPost
  } = usePosts();

  const {
    joinedEvents,
    addJoinedEvent,
    removeJoinedEvent,
    getEventsByStatus
  } = useJoinedEvents();
  
  const { toast, showToast, hideToast } = useToast();

  // 3️⃣ FONKSİYON TANIMLAMALARI (useEffect'ten ÖNCE)
  const initializeApp = async () => {
    try {
      // Firebase başlatma
      await new Promise(resolve => setTimeout(resolve, 2000));
      setFirebaseInitializing(false);

      // Onboarding kontrolü
      const hasCompletedOnboarding = await AsyncStorage.getItem(ONBOARDING_KEY);
      if (!hasCompletedOnboarding) {
        setShowOnboarding(true);
      }
      setCheckingOnboarding(false);
    } catch (error) {
      console.error('App initialization error:', error);
      setFirebaseInitializing(false);
      setCheckingOnboarding(false);
    }
  };

  const handleCompleteOnboarding = async () => {
    try {
      await AsyncStorage.setItem(ONBOARDING_KEY, 'true');
      setShowOnboarding(false);
      setOnboardingStep(0);
    } catch (error) {
      console.error('Error saving onboarding state:', error);
    }
  };

  const handleLogin = async (email, password) => {
    if (!email || !password) {
      showToast('Lütfen tüm alanları doldurun', 'error');
      return;
    }
    
    try {
      const result = await login(email, password);
      if (result.success) {
        showToast(result.message, 'success');
      } else {
        showToast(result.message || 'Giriş yapılamadı', 'error');
      }
    } catch (error) {
      console.error('Login error:', error);
      showToast('Giriş sırasında bir hata oluştu', 'error');
    }
  };

  const handleRegister = async (registerData) => {
    if (!registerData.name || !registerData.email || !registerData.password || !registerData.confirmPassword) {
      showToast('Lütfen tüm zorunlu alanları doldurun', 'error');
      return;
    }
    
    if (registerData.password !== registerData.confirmPassword) {
      showToast('Şifreler eşleşmiyor', 'error');
      return;
    }
    
    if (registerData.password.length < 6) {
      showToast('Şifre en az 6 karakter olmalıdır', 'error');
      return;
    }
    
    try {
      const result = await register(registerData);
      if (result && result.success) {
        showToast('Kayıt başarılı! Giriş yapabilirsiniz.', 'success');
        setCurrentScreen('login');
      } else {
        showToast(result?.message || 'Kayıt başarısız', 'error');
      }
    } catch (error) {
      console.error('Register error:', error);
      showToast('Kayıt sırasında bir hata oluştu', 'error');
    }
  };

  const handleLogout = () => {
    Alert.alert(
      'Çıkış Yap',
      'Çıkış yapmak istediğinizden emin misiniz?',
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Çıkış Yap',
          style: 'destructive',
          onPress: () => {
            const result = logout();
            if (result.success) {
              showToast(result.message, 'info');
            }
          }
        }
      ]
    );
  };

  const handleCreatePost = async (postData) => {
    if (!postData.title || !postData.description || !postData.location ||
      !postData.location.district ||
        !postData.date || !postData.time || !postData.participantLimit) {
      showToast('Lütfen tüm zorunlu (*) alanları doldurun', 'error');
      return { success: false, message: 'Lütfen tüm zorunlu alanları doldurun' };
    }

    if (postData.category === 'boardgame' && !postData.boardGame) {
      showToast('Lütfen masa oyunu seçimi yapın', 'error');
      return { success: false, message: 'Lütfen masa oyunu seçimi yapın' };
    }

    try {
      const result = await createPost(postData, user);
      if (result.success) {
        showToast(result.message, 'success');
        
        // ✅ Kendi ilanını joinedEvents'e ekle (sohbet listesinde görünsün)
        const newEvent = {
            id: createdPostId,
            postId: createdPostId,
            title: postData.title,
          category: postData.category,
          location: postData.location?.address || postData.location,
          district: postData.location?.district,
          date: postData.date,
          time: postData.time,
          status: 'upcoming',
          author: user?.name || 'Siz',
          authorAvatar: user?.avatar,
          joinedAt: new Date().toISOString().split('T')[0],
          currentParticipants: 1,
          participantLimit: postData.participantLimit,
        };
        
        addJoinedEvent(newEvent);
        
        setUser({
          ...user,
          createdPostsCount: (user.createdPostsCount || 0) + 1
        });
        return result;
      } else {
        showToast(result.message || 'İlan oluşturulamadı', 'error');
        return result;
      }
    } catch (error) {
      console.error('Create post error:', error);
      showToast('İlan oluşturulurken hata oluştu', 'error');
      return { success: false, message: error.message || 'İlan oluşturulurken hata oluştu' };
    }
  };

  const handleJoinPost = async (postId) => {
    if (!isAuthenticated) {
      Alert.alert(
        'Giriş Gerekli',
        'Etkinliklere katılmak için giriş yapmalısınız.',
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
    
    try {
      const result = await joinPost(postId, user);
      if (result.success) if (result.success) {
          showToast(result.message, 'success');

          // ✅ Kendi ilanını da "joinedEvents" listene ekle (chat listte görünsün)
          const joinedEvent = {
            id: result.post.id,                 // ✅ postId olmalı (sen join'de de böyle yapıyorsun)
            title: result.post.title,
            category: result.post.category,
            location: result.post.location,
            district: result.post.district,
            date: result.post.date,
            time: result.post.time,
            status: 'upcoming',
            author: result.post.author,
            authorAvatar: result.post.authorAvatar,
            joinedAt: new Date().toISOString().split('T')[0],
          };

          addJoinedEvent(joinedEvent);

          setUser({
            ...user,
            createdPostsCount: (user.createdPostsCount || 0) + 1
          });

          return result;
        } else {
        showToast(result.message || 'Etkinliğe katılamadınız', 'error');
      }
    } catch (error) {
      console.error('Join post error:', error);
      showToast('Katılım sırasında hata oluştu', 'error');
    }
  };

  const handleLeaveEvent = (eventId) => {
    Alert.alert(
      'Etkinlikten Çık',
      'Bu etkinlikten çıkmak istediğinizden emin misiniz?',
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Çık',
          style: 'destructive',
          onPress: () => {
            removeJoinedEvent(eventId);
            leavePost(eventId);
            showToast('Etkinlikten çıkıldı', 'info');
          }
        }
      ]
    );
  };

  const handleSaveProfile = async (updatedUser) => {
    const result = await setUser(updatedUser);
    if (result.success) {
      showToast('Profil bilgileriniz güncellendi!', 'success');
    } else {
      showToast(result.message || 'Profil güncellenemedi', 'error');
    }
  };

  const handleGuestLogin = () => {
    setIsGuestMode(false);
    setCurrentScreen('login');
  };

  const handleGuestBrowse = () => {
    setIsFirstLaunch(false);
  };

  // 4️⃣ useEffect'LER (fonksiyon tanımlamalarından SONRA)
  useEffect(() => {
    initializeApp();
  }, []);

  useEffect(() => {
    if (isAuthenticated) {
      setIsFirstLaunch(false);
    }
  }, [isAuthenticated]);

  // 5️⃣ ŞARTLI RENDER'LAR
  if (firebaseInitializing || checkingOnboarding) {
    return <FirebaseLoadingScreen />;
  }

  if (showOnboarding) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor={colors.white}
          translucent={false}
        />
        <EnhancedOnboardingSlider
          visible={true}
          onComplete={handleCompleteOnboarding}
          currentStep={onboardingStep}
          onStepChange={setOnboardingStep}
        />
      </SafeAreaView>
    );
  }

  if (!isAuthenticated && !isGuestMode) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor={colors.white}
          translucent={false}
        />
        <Toast {...toast} onHide={hideToast} />
        {currentScreen === 'login' ? (
          <LoginScreen
            onLogin={handleLogin}
            onNavigateToRegister={() => setCurrentScreen('register')}
            showToast={showToast}
          />
        ) : (
          <RegisterScreen
            onRegister={handleRegister}
            onNavigateToLogin={() => setCurrentScreen('login')}
            showToast={showToast}
          />
        )}
      </SafeAreaView>
    );
  }

  if (isFirstLaunch && isGuestMode) {
    return (
      <SafeAreaView style={styles.container}>
        <StatusBar
          barStyle="dark-content"
          backgroundColor={colors.white}
          translucent={false}
        />
        <Toast {...toast} onHide={hideToast} />
        <GuestPreviewScreen
          onLogin={handleGuestLogin}
          onBrowse={handleGuestBrowse}
        />
      </SafeAreaView>
    );
  }

  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.loadingContainer}>
          <Text style={styles.loadingEmoji}>🤔</Text>
          <Text style={styles.loadingText}>Buluşma</Text>
          <Text style={styles.loadingSubtext}>Yükleniyor...</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={colors.white}
        translucent={false}
      />
      <Toast {...toast} onHide={hideToast} />

      <MainScreen
        user={user}
        isAuthenticated={isAuthenticated}
        isGuestMode={isGuestMode}
        onLogout={handleLogout}
        onSaveProfile={handleSaveProfile}
        posts={posts}
        isLoading={isLoading}
        userJoinedPostIds={userJoinedPostIds}
        onCreatePost={handleCreatePost}
        onJoinPost={handleJoinPost}
        joinedEvents={joinedEvents}
        onLeaveEvent={handleLeaveEvent}
        getEventsByStatus={getEventsByStatus}
        setIsGuestMode={setIsGuestMode}
        setCurrentScreen={setCurrentScreen}
        showToast={showToast}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
    paddingTop: Platform.OS === 'android' ? StatusBar.currentHeight : 0,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: colors.white,
  },
  loadingEmoji: {
    fontSize: 80,
    marginBottom: 20,
  },
  loadingText: {
    fontSize: 32,
    fontWeight: 'bold',
    color: colors.dark,
    marginBottom: 8,
  },
  loadingSubtext: {
    fontSize: 16,
    color: colors.gray,
  },
});
