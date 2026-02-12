// src/screens/CafesScreen.js
import React, { useState, useEffect } from 'react';
import {
  ScrollView,
  View,
  Text,
  StyleSheet,
  ActivityIndicator,
  TouchableOpacity,
  Alert,
  Modal,
  Linking,
  Platform,
  Image
} from 'react-native';
import { db, Collections, authService } from '../../config/firebase';
import { MapViewComponent } from '../maps/MapViewComponent';
import { AddCafeModal } from '../../modals/AddCafeModal';
import { ADMIN_EMAILS } from '../../config/adminConfig';

export const CafesScreen = () => {
  const [cafes, setCafes] = useState([]);
  const [loading, setLoading] = useState(true);
  const [isAdminUser, setIsAdminUser] = useState(false);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editingCafe, setEditingCafe] = useState(null);
  const [selectedCafe, setSelectedCafe] = useState(null);
  const [showMapModal, setShowMapModal] = useState(false);

  // Admin kontrolü
  useEffect(() => {
    const currentUser = authService.currentUser;
    if (currentUser && ADMIN_EMAILS.includes(currentUser.email)) {
      setIsAdminUser(true);
      console.log('✅ Admin girişi tespit edildi:', currentUser.email);
    } else {
      setIsAdminUser(false);
    }
  }, []);

  // Kafeler real-time listener
  useEffect(() => {
    const unsubscribe = db
      .collection(Collections.CAFES)
      .where('isActive', '==', true)
      .onSnapshot(
        (snapshot) => {
          const cafesData = snapshot.docs.map(doc => ({
            id: doc.id,
            ...doc.data(),
          }));
          
          // Client-side sıralama
          cafesData.sort((a, b) => (a.order || 0) - (b.order || 0));
          
          console.log('✅ Kafeler yüklendi:', cafesData.length);
          setCafes(cafesData);
          setLoading(false);
        },
        (error) => {
          console.error('❌ Kafeler yüklenirken hata:', error);
          setLoading(false);
        }
      );

    return () => unsubscribe();
  }, []);

  const handleAddCafe = () => {
    setEditingCafe(null);
    setShowAddModal(true);
  };

  const handleEditCafe = (cafe) => {
    setEditingCafe(cafe);
    setShowAddModal(true);
  };

  const handleDeleteCafe = (cafe) => {
    Alert.alert(
      'Kafeyi Sil',
      `"${cafe.name}" kafeyi silmek istediğinize emin misiniz?`,
      [
        { text: 'İptal', style: 'cancel' },
        {
          text: 'Sil',
          style: 'destructive',
          onPress: async () => {
            try {
              await db.collection(Collections.CAFES).doc(cafe.id).delete();
              Alert.alert('Başarılı', 'Kafe silindi!');
            } catch (error) {
              console.error('Delete error:', error);
              Alert.alert('Hata', 'Kafe silinirken hata oluştu');
            }
          }
        }
      ]
    );
  };

  const handleShowMap = (cafe) => {
    setSelectedCafe(cafe);
    setShowMapModal(true);
  };

  const handleOpenDirections = (cafe) => {
    const scheme = Platform.select({
      ios: 'maps:',
      android: 'geo:'
    });
    const url = Platform.select({
      ios: `${scheme}?q=${cafe.latitude},${cafe.longitude}&ll=${cafe.latitude},${cafe.longitude}`,
      android: `${scheme}${cafe.latitude},${cafe.longitude}?q=${cafe.latitude},${cafe.longitude}(${cafe.name})`
    });

    Linking.canOpenURL(url)
      .then((supported) => {
        if (supported) {
          return Linking.openURL(url);
        } else {
          // Fallback to Google Maps web
          const googleMapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${cafe.latitude},${cafe.longitude}`;
          return Linking.openURL(googleMapsUrl);
        }
      })
      .catch((err) => {
        console.error('Harita açılamadı:', err);
        Alert.alert('Hata', 'Harita uygulaması açılamadı');
      });
  };

  if (loading) {
    return (
      <View style={[styles.container, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator size="large" color="#007AFF" />
        <Text style={{ marginTop: 16, color: '#666' }}>Kafeler yükleniyor...</Text>
      </View>
    );
  }

  return (
    <>
      <ScrollView style={styles.container}>
        {/* Admin Header */}
        {isAdminUser && (
          <View style={styles.adminHeader}>
            <View style={styles.adminBadge}>
              <Text style={styles.adminBadgeText}>👑 Admin Modu</Text>
            </View>
            <TouchableOpacity
              style={styles.addButton}
              onPress={handleAddCafe}
            >
              <Text style={styles.addButtonText}>➕ Yeni Kafe Ekle</Text>
            </TouchableOpacity>
          </View>
        )}

        <View style={styles.info}>
          <Text style={styles.infoIcon}>ℹ️</Text>
          <Text style={styles.infoText}>
            Bu mekanlarda etkinlik düzenleyerek veya katılarak özel indirimlerden yararlanabilirsiniz.
          </Text>
        </View>

        {/* Yakında Banner */}
        <View style={styles.comingSoonBanner}>
          <Text style={styles.comingSoonIcon}>🚀</Text>
          <View style={styles.comingSoonContent}>
            <Text style={styles.comingSoonTitle}>Yakında...</Text>
            <Text style={styles.comingSoonText}>
              Daha fazla anlaşmalı kafe ve mekan yakında eklenecek!
            </Text>
          </View>
        </View>

        {/* Kafe Listesi */}
        {cafes.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>🪴</Text>
            <Text style={styles.emptyTitle}>Henüz sponsor kafe yok</Text>
            {isAdminUser && (
              <Text style={styles.emptySubtitle}>Yukarıdaki butondan yeni kafe ekleyin</Text>
            )}
          </View>
        ) : (
          cafes.map((cafe) => (
            <View key={cafe.id} style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={[styles.iconContainer, { backgroundColor: cafe.bgColor || '#E8F5E9' }]}>
                  <Text style={styles.icon}>{cafe.icon || '🪴'}</Text>
                </View>
                <View style={styles.cardHeaderInfo}>
                  <Text style={styles.name}>{cafe.name}</Text>
                  <Text style={styles.district}>📍 {cafe.district}, {cafe.city}</Text>
                </View>
              </View>

              {/* İndirim Rozeti */}
              {cafe.discount && (
                <View style={[styles.discountBadge, { backgroundColor: cafe.color || '#4CAF50' }]}>
                  <Text style={styles.discountText}>{cafe.discount}</Text>
                </View>
              )}

              {cafe.category && (
                <View style={styles.categoryContainer}>
                  <Text style={[styles.category, { color: cafe.color || '#4CAF50' }]}>
                    {cafe.category}
                  </Text>
                </View>
              )}

              {/* Özellikler */}
              {cafe.features && cafe.features.length > 0 && (
                <View style={styles.featuresContainer}>
                  <Text style={styles.featuresTitle}>Özellikler:</Text>
                  <View style={styles.features}>
                    {cafe.features.map((feature, idx) => (
                      <View key={`${cafe.id}-feature-${idx}`} style={styles.featureTag}>
                        <Text style={styles.featureText}>✓ {feature}</Text>
                      </View>
                    ))}
                  </View>
                </View>
              )}

              <View style={styles.details}>
                <View style={styles.detailRow}>
                  <Image source={require('../../assets/icons/location.png')} style={{ width: 14, height: 14, marginRight: 6, marginTop: 2 }} />
                  <Text style={styles.detailText}>{cafe.address}</Text>
                </View>
                {cafe.hours && (
                  <View style={styles.detailRow}>
                    <Image source={require('../../assets/icons/clock.png')} style={{ width: 14, height: 14, marginRight: 6, marginTop: 2 }} />
                    <Text style={styles.detailText}>{cafe.hours}</Text>
                  </View>
                )}
              </View>

              {/* Haritada Gör Butonu */}
              {cafe.latitude && cafe.longitude && (
                <TouchableOpacity
                  style={styles.mapButton}
                  onPress={() => handleShowMap(cafe)}
                >
                  <Image source={require('../../assets/icons/map1.png')} style={{ width: 16, height: 16, marginRight: 6 }} />
                  <Text style={styles.mapButtonText}>Haritada Gör</Text>
                </TouchableOpacity>
              )}

              <View style={styles.promoBox}>
                <Text style={styles.promoText}>
                  💡 Bu mekanda etkinlik oluştururken indirim kodunu belirtin
                </Text>
              </View>

              {/* Admin Butonları */}
              {isAdminUser && (
                <View style={styles.adminActions}>
                  <TouchableOpacity
                    style={styles.adminButton}
                    onPress={() => handleEditCafe(cafe)}
                  >
                    <Text style={styles.adminButtonText}>✏️ Düzenle</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.adminButton, styles.deleteButton]}
                    onPress={() => handleDeleteCafe(cafe)}
                  >
                    <Text style={styles.adminButtonText}>🗑️ Sil</Text>
                  </TouchableOpacity>
                </View>
              )}
            </View>
          ))
        )}

        <View style={{ height: 100 }} />
      </ScrollView>
      {isAdminUser && (
        <AddCafeModal
          visible={showAddModal}
          onClose={() => {
            setShowAddModal(false);
            setEditingCafe(null);
          }}
          editingCafe={editingCafe}
        />
      )}
      {selectedCafe && (
        <Modal
          visible={showMapModal}
          animationType="slide"
          onRequestClose={() => setShowMapModal(false)}
        >
          <View style={styles.mapModal}>
            <View style={styles.mapModalHeader}>
              <TouchableOpacity
                style={styles.mapModalClose}
                onPress={() => setShowMapModal(false)}
              >
                <Text style={styles.closeIcon}>✕</Text>
              </TouchableOpacity>
              <View style={styles.mapModalTitleContainer}>
                <Text style={styles.mapModalTitle}>{selectedCafe.name}</Text>
                <Text style={styles.mapModalSubtitle}>
                  📍 {selectedCafe.district}, {selectedCafe.city}
                </Text>
              </View>
              <View style={{ width: 40 }} />
            </View>

            <View style={styles.mapContainer}>
              <MapViewComponent
                latitude={selectedCafe.latitude}
                longitude={selectedCafe.longitude}
                markers={[
                  {
                    id: selectedCafe.id,
                    latitude: selectedCafe.latitude,
                    longitude: selectedCafe.longitude,
                    title: selectedCafe.name,
                    description: selectedCafe.address,
                  },
                ]}
              />
              
              {/* Yol Tarifi Butonu - Harita Üzerinde Sağ Alt Köşe */}
              <TouchableOpacity
                style={styles.directionsButton}
                onPress={() => handleOpenDirections(selectedCafe)}
              >
                <Text style={styles.directionsIcon}>🧭</Text>
                <Text style={styles.directionsText}>Yol Tarifi</Text>
              </TouchableOpacity>
            </View>

            <View style={styles.mapModalFooter}>
              <View style={styles.mapModalInfo}>
                <View style={styles.mapInfoHeader}>
                  <Text style={styles.cafeIcon}>{selectedCafe.icon || '🪴'}</Text>
                  <View style={styles.mapInfoText}>
                    <Text style={styles.mapModalInfoTitle}>{selectedCafe.name}</Text>
                    <Text style={styles.mapModalInfoCategory}>{selectedCafe.category}</Text>
                  </View>
                </View>
                
                {selectedCafe.discount && (
                  <View style={[styles.discountBadgeModal, { backgroundColor: selectedCafe.color || '#4CAF50' }]}>
                    <Text style={styles.discountTextModal}>{selectedCafe.discount}</Text>
                  </View>
                )}

                <Text style={styles.mapModalInfoText}>📍 {selectedCafe.address}</Text>
                <Text style={styles.mapModalInfoText}>🕐 {selectedCafe.hours || 'Çalışma saatleri belirtilmemiş'}</Text>
                
                <View style={styles.coordinatesContainer}>
                  <Text style={styles.mapModalCoordinates}>
                    📌 {selectedCafe.latitude.toFixed(6)}, {selectedCafe.longitude.toFixed(6)}
                  </Text>
                </View>
              </View>
              
              <TouchableOpacity
                style={[styles.mapModalButton, { backgroundColor: selectedCafe.color || '#4CAF50' }]}
                onPress={() => setShowMapModal(false)}
              >
                <Text style={styles.mapModalButtonText}>Kapat</Text>
              </TouchableOpacity>
            </View>
          </View>
        </Modal>
      )}
    </>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f8f9fa',
  },
  adminHeader: {
    backgroundColor: '#667eea',
    padding: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  adminBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
  },
  adminBadgeText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  addButton: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 12,
  },
  addButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  info: {
    backgroundColor: '#E3F2FD',
    marginHorizontal: 20,
    marginTop: 16,
    marginBottom: 16,
    padding: 16,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  infoIcon: {
    fontSize: 20,
    marginRight: 12,
  },
  infoText: {
    flex: 1,
    fontSize: 14,
    color: '#1565C0',
    lineHeight: 20,
  },
  comingSoonBanner: {
    backgroundColor: '#FFF9E6',
    marginHorizontal: 20,
    marginBottom: 16,
    padding: 16,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#FFE082',
  },
  comingSoonIcon: {
    fontSize: 24,
    marginRight: 12,
  },
  comingSoonContent: {
    flex: 1,
  },
  comingSoonTitle: {
    fontSize: 15,
    fontWeight: 'bold',
    color: '#F57C00',
    marginBottom: 4,
  },
  comingSoonText: {
    fontSize: 13,
    color: '#E65100',
    lineHeight: 18,
  },
  emptyState: {
    padding: 40,
    alignItems: 'center',
  },
  emptyIcon: {
    fontSize: 64,
    marginBottom: 16,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 8,
  },
  emptySubtitle: {
    fontSize: 14,
    color: '#666',
    textAlign: 'center',
  },
  card: {
    backgroundColor: '#ffffff',
    marginHorizontal: 20,
    marginBottom: 16,
    padding: 20,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#f0f0f0',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 16,
  },
  iconContainer: {
    width: 50,
    height: 50,
    borderRadius: 25,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  icon: {
    fontSize: 24,
  },
  cardHeaderInfo: {
    flex: 1,
  },
  name: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 4,
  },
  district: {
    fontSize: 14,
    color: '#666',
  },
  discountBadge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 12,
    marginLeft: 62,
    marginTop: -10,
    marginBottom: 8,
  },
  discountText: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  categoryContainer: {
    marginBottom: 12,
  },
  category: {
    fontSize: 14,
    fontWeight: '600',
  },
  featuresContainer: {
    marginBottom: 16,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  featuresTitle: {
    fontSize: 13,
    color: '#666',
    marginBottom: 8,
    fontWeight: '600',
  },
  features: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  featureTag: {
    backgroundColor: '#f5f5f5',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 12,
    marginRight: 8,
    marginBottom: 8,
  },
  featureText: {
    fontSize: 12,
    color: '#555',
    fontWeight: '500',
  },
  details: {
    marginBottom: 12,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  detailIcon: {
    fontSize: 14,
    marginRight: 8,
    width: 20,
  },
  detailText: {
    fontSize: 14,
    color: '#555',
    flex: 1,
  },
  mapButton: {
    backgroundColor: '#007AFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 12,
    marginBottom: 12,
  },
  mapButtonIcon: {
    fontSize: 16,
    marginRight: 6,
  },
  mapButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  promoBox: {
    backgroundColor: '#FFF3E0',
    padding: 12,
    borderRadius: 8,
    borderLeftWidth: 3,
    borderLeftColor: '#FF9800',
    marginBottom: 12,
  },
  promoText: {
    fontSize: 12,
    color: '#E65100',
    lineHeight: 18,
  },
  adminActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
    paddingTop: 12,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  adminButton: {
    flex: 1,
    backgroundColor: '#2196F3',
    paddingVertical: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  deleteButton: {
    backgroundColor: '#f44336',
  },
  adminButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  // Map Modal Styles
  mapModal: {
    flex: 1,
    backgroundColor: '#fff',
  },
  mapModalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 16,
    borderBottomWidth: 1,
    borderBottomColor: '#e0e0e0',
    backgroundColor: '#fff',
  },
  mapModalClose: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
  },
  closeIcon: {
    fontSize: 24,
    color: '#666',
  },
  mapModalTitleContainer: {
    flex: 1,
    alignItems: 'center',
  },
  mapModalTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 2,
  },
  mapModalSubtitle: {
    fontSize: 12,
    color: '#666',
  },
  mapContainer: {
    flex: 1,
    position: 'relative',
  },
  directionsButton: {
    position: 'absolute',
    bottom: 20,
    right: 20,
    backgroundColor: '#4CAF50',
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 25,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 5,
  },
  directionsIcon: {
    fontSize: 18,
    marginRight: 6,
  },
  directionsText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  mapModalFooter: {
    padding: 16,
    borderTopWidth: 1,
    borderTopColor: '#e0e0e0',
    backgroundColor: '#fff',
  },
  mapModalInfo: {
    marginBottom: 16,
  },
  mapInfoHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  cafeIcon: {
    fontSize: 32,
    marginRight: 12,
  },
  mapInfoText: {
    flex: 1,
  },
  mapModalInfoTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#1a1a1a',
    marginBottom: 2,
  },
  mapModalInfoCategory: {
    fontSize: 13,
    color: '#666',
    fontWeight: '600',
  },
  discountBadgeModal: {
    alignSelf: 'flex-start',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 12,
    marginBottom: 12,
  },
  discountTextModal: {
    color: '#fff',
    fontSize: 13,
    fontWeight: '700',
  },
  mapModalInfoText: {
    fontSize: 14,
    color: '#666',
    marginBottom: 6,
  },
  coordinatesContainer: {
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: '#f0f0f0',
  },
  mapModalCoordinates: {
    fontSize: 11,
    color: '#999',
    fontFamily: 'monospace',
  },
  mapModalButton: {
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
  },
  mapModalButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },
});
