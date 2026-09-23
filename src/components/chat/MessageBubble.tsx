/**
 * MessageBubble — renders individual chat messages
 * Handles: text, file, image, system, system_intro message types
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Linking, Alert, Modal, SafeAreaView, Dimensions } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius } from '../../theme';
import { formatTime } from '../../utils/chatUtils';
import { API_BASE_URL } from '../../config/env';

const { width: SCREEN_WIDTH, height: SCREEN_HEIGHT } = Dimensions.get('window');

interface Props {
  message: any;
  isOwn: boolean;
  showTime?: boolean;
}

export default function MessageBubble({ message, isOwn, showTime = true }: Props) {
  const isSystem =
    message.messageType === 'system' ||
    message.messageType === 'system_intro' ||
    message.isSystemMessage;

  if (isSystem) {
    return (
      <View style={styles.systemContainer}>
        <View style={styles.systemBubble}>
          <Icon name="info" size={13} color="#6B7A99" style={{ marginRight: 6 }} />
          <Text style={styles.systemText}>{message.content}</Text>
        </View>
      </View>
    );
  }

  const isFile = message.messageType === 'file';
  const isImage = message.messageType === 'image';
  const [previewVisible, setPreviewVisible] = useState(false);

  const handleOpenUrl = async () => {
    const url = message.fileUrl;
    if (!url) return;
    try {
      if (url.startsWith('file://') || url.startsWith('content://')) {
        // Safe check for local paths to avoid crashes
        Alert.alert('Local Preview', `File: ${message.fileName || (isImage ? 'image.jpg' : 'document')}`);
        return;
      }
      
      // If it is a relative server path, resolve it with base API URL
      const finalUrl = url.startsWith('http') ? url : `${API_BASE_URL}${url}`;
      
      const supported = await Linking.canOpenURL(finalUrl);
      if (supported) {
        await Linking.openURL(finalUrl);
      } else {
        Alert.alert('Error', 'Cannot open file URL');
      }
    } catch (err) {
      Alert.alert('Error', 'Failed to open file');
    }
  };

  const handleImagePress = () => {
    setPreviewVisible(true);
  };

  return (
    <View style={[styles.wrapper, isOwn ? styles.wrapperRight : styles.wrapperLeft]}>
      <View style={[
        styles.bubble,
        isOwn ? styles.bubbleOwn : styles.bubbleOther,
        isImage && {
          backgroundColor: 'transparent',
          paddingHorizontal: 0,
          paddingVertical: 0,
          borderWidth: 1,
          borderColor: Colors.accentNavy,
          borderRadius: BorderRadius.md,
          overflow: 'hidden',
        },
      ]}>
        {/* Image Message */}
        {isImage && message.fileUrl ? (
          <TouchableOpacity onPress={handleImagePress}>
            <Image
              source={{ uri: message.fileUrl.startsWith('http') || message.fileUrl.startsWith('file://') || message.fileUrl.startsWith('content://') ? message.fileUrl : `${API_BASE_URL}${message.fileUrl}` }}
              style={styles.imagePreview}
              resizeMode="cover"
            />
          </TouchableOpacity>
        ) : null}

        {/* File Message */}
        {isFile && message.fileUrl ? (
          <TouchableOpacity
            style={styles.fileContainer}
            onPress={handleOpenUrl}
          >
            <Icon name="paperclip" size={16} color={isOwn ? Colors.white : Colors.accent} />
            <Text style={[styles.fileName, isOwn && styles.fileNameOwn]} numberOfLines={1}>
              {message.fileName || 'File'}
            </Text>
            <Icon name="download" size={14} color={isOwn ? Colors.white : Colors.textMuted} />
          </TouchableOpacity>
        ) : null}

        {/* Text Message */}
        {message.content ? (
          <Text style={[styles.text, isOwn ? styles.textOwn : styles.textOther]}>
            {message.content}
          </Text>
        ) : null}

        {/* Timestamp + Read status */}
        {showTime && (
          <View style={[styles.meta, isOwn ? styles.metaRight : styles.metaLeft]}>
            <Text style={[
              styles.time,
              isOwn ? styles.timeOwn : styles.timeOther,
              isImage && { color: Colors.textMuted },
            ]}>
              {formatTime(message.timestamp)}
            </Text>
            {isOwn && (
              <Icon
                name="check-circle"
                size={11}
                color={
                  message.readBy && message.readBy.length > 1
                    ? Colors.success
                    : isImage
                    ? Colors.gray400
                    : 'rgba(255,255,255,0.6)'
                }
                style={{ marginLeft: 3 }}
              />
            )}
          </View>
        )}
      </View>

      {/* Image Preview Modal */}
      {isImage && message.fileUrl && (
        <Modal visible={previewVisible} transparent animationType="fade" onRequestClose={() => setPreviewVisible(false)}>
          <View style={styles.modalContainer}>
            <Image
              source={{ uri: message.fileUrl.startsWith('http') || message.fileUrl.startsWith('file://') || message.fileUrl.startsWith('content://') ? message.fileUrl : `${API_BASE_URL}${message.fileUrl}` }}
              style={styles.modalImage}
              resizeMode="contain"
            />
            <TouchableOpacity style={styles.modalCloseBtn} onPress={() => setPreviewVisible(false)}>
              <Icon name="x" size={24} color={Colors.white} />
            </TouchableOpacity>
          </View>
        </Modal>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    paddingHorizontal: Spacing.base,
    paddingVertical: 3,
    maxWidth: '80%',
  },
  wrapperRight: {
    alignSelf: 'flex-end',
    alignItems: 'flex-end',
  },
  wrapperLeft: {
    alignSelf: 'flex-start',
    alignItems: 'flex-start',
  },
  bubble: {
    borderRadius: BorderRadius.lg,
    paddingHorizontal: 14,
    paddingVertical: 10,
    maxWidth: '100%',
  },
  bubbleOwn: {
    backgroundColor: Colors.accentNavy,
    borderBottomRightRadius: 4,
  },
  bubbleOther: {
    backgroundColor: Colors.white,
    borderBottomLeftRadius: 4,
    borderWidth: 1,
    borderColor: Colors.gray200,
  },
  text: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    lineHeight: 20,
  },
  textOwn: {
    color: Colors.white,
  },
  textOther: {
    color: Colors.text,
  },
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 4,
  },
  metaRight: {
    justifyContent: 'flex-end',
  },
  metaLeft: {
    justifyContent: 'flex-start',
  },
  time: {
    fontFamily: Fonts.family,
    fontSize: 10,
  },
  timeOwn: {
    color: 'rgba(255,255,255,0.65)',
  },
  timeOther: {
    color: Colors.textMuted,
  },
  imagePreview: {
    width: 200,
    height: 150,
    borderRadius: BorderRadius.md,
    marginBottom: 6,
  },
  fileContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  fileName: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.text,
    flex: 1,
    textDecorationLine: 'underline',
  },
  fileNameOwn: {
    color: Colors.white,
  },
  // System message styles
  systemContainer: {
    alignItems: 'center',
    paddingVertical: 6,
    paddingHorizontal: Spacing.base,
  },
  systemBubble: {
    backgroundColor: '#EEF2FF',
    borderRadius: BorderRadius.full,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '90%',
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  systemText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: '#3730A3',
    flex: 1,
    lineHeight: 16,
  },
  // Modal Preview Styles
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalCloseBtn: {
    position: 'absolute',
    top: 50,
    right: 25,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  modalImage: {
    width: SCREEN_WIDTH,
    height: SCREEN_HEIGHT * 0.8,
  },
});
