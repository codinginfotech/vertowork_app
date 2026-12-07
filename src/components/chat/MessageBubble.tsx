/**
 * MessageBubble — renders individual chat messages
 * Handles: text, file, image, system, system_intro, edited, deleted and pinned messages.
 * Long press opens the message actions (phones have no hover).
 */
import React, { useState } from 'react';
import { View, Text, StyleSheet, Image, TouchableOpacity, Linking, Alert, Modal, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius } from '../../theme';
import { formatTime } from '../../utils/chatUtils';
import {
  DELETED_MESSAGE_TEXT,
  getMessageText,
  isEmojiOnly,
  isImageMessage,
  resolveFileUrl,
} from '../../utils/chatMessages';

// Bubbles take up to 80% of the row, capped so lines stay readable on tablets.
const MAX_BUBBLE_WIDTH = 560;

interface Props {
  message: any;
  isOwn: boolean;
  /** The other participant: a message they have read shows as seen. */
  otherUserId?: string;
  otherUserName?: string;
  /** Text to highlight (search inside the chat). */
  searchTerm?: string;
  /** This bubble is the search match currently selected. */
  isCurrentMatch?: boolean;
  onLongPress?: (message: any) => void;
}

function HighlightedText({ text, term, style }: { text: string; term?: string; style: any }) {
  if (!term?.trim()) return <Text style={style}>{text}</Text>;
  const parts = text.split(new RegExp(`(${term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')})`, 'gi'));
  return (
    <Text style={style}>
      {parts.map((part, i) =>
        part.toLowerCase() === term.toLowerCase() ? (
          <Text key={i} style={styles.highlight}>{part}</Text>
        ) : (
          part
        ),
      )}
    </Text>
  );
}

export default function MessageBubble({
  message,
  isOwn,
  otherUserId,
  otherUserName,
  searchTerm,
  isCurrentMatch,
  onLongPress,
}: Props) {
  const [previewVisible, setPreviewVisible] = useState(false);
  const { width: windowWidth } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const bubbleMaxWidth = Math.min(windowWidth * 0.8, MAX_BUBBLE_WIDTH);

  const isSystem =
    message.messageType === 'system' ||
    message.messageType === 'system_intro' ||
    message.isSystemMessage;

  if (isSystem) {
    return (
      <View style={styles.systemContainer}>
        <View style={styles.systemBubble}>
          <Icon name="info" size={13} color="#6B7A99" style={styles.systemIcon} />
          <Text style={styles.systemText}>{getMessageText(message)}</Text>
        </View>
      </View>
    );
  }

  const isDeleted = !!message.deletedAt;
  const isImage = !isDeleted && isImageMessage(message);
  const isFile = !isDeleted && !isImage && !!message.fileUrl && message.messageType === 'file';
  const text = getMessageText(message);
  const showText = !isDeleted && !isImage && !isFile && !!text;
  const emojiOnly = showText && (message.messageType || 'text') === 'text' && isEmojiOnly(text);
  const fileUrl = resolveFileUrl(message.fileUrl);
  const handleLongPress = onLongPress ? () => onLongPress(message) : undefined;
  // A failed send opens its actions (retry / remove) on a plain tap too.
  const isFailed = isOwn && message.deliveryStatus === 'failed';

  const openFile = async () => {
    if (!fileUrl) return;
    if (fileUrl.startsWith('file://') || fileUrl.startsWith('content://')) {
      Alert.alert('Local Preview', `File: ${message.fileName || 'document'}`);
      return;
    }
    try {
      await Linking.openURL(fileUrl);
    } catch {
      Alert.alert('Error', 'Failed to open file');
    }
  };

  const seen = message.readBy?.some((r: any) => String(r) === String(otherUserId));
  const plainBackground = isImage || emojiOnly;

  const meta = (
    <View style={[styles.meta, isOwn ? styles.metaRight : styles.metaLeft]}>
      {message.pinned && (
        <Icon name="bookmark" size={10} color={Colors.accent} style={styles.pinIcon} />
      )}
      {!!message.editedAt && !isDeleted && <Text style={styles.edited}>Edited</Text>}
      <Text style={styles.time}>{formatTime(message.timestamp)}</Text>
      {isOwn && !isDeleted && (
        message.deliveryStatus === 'sending' ? (
          <Text style={styles.sending}>sending…</Text>
        ) : message.deliveryStatus === 'failed' ? (
          <Text style={styles.failed}>Not sent · tap to retry</Text>
        ) : (
          <Text style={seen ? styles.tickSeen : styles.tick}>{seen ? '✓✓' : '✓'}</Text>
        )
      )}
    </View>
  );

  return (
    <View style={[styles.wrapper, { maxWidth: bubbleMaxWidth }, isOwn ? styles.wrapperRight : styles.wrapperLeft]}>
      {!!message.senderName && (
        <Text style={[styles.senderName, isOwn ? styles.textRight : null]}>
          {isOwn || !otherUserName ? message.senderName : `${message.senderName} · ${otherUserName}`}
        </Text>
      )}

      <TouchableOpacity
        activeOpacity={0.85}
        onPress={
          isFailed ? handleLongPress : isImage ? () => setPreviewVisible(true) : isFile ? openFile : undefined
        }
        onLongPress={handleLongPress}
        delayLongPress={300}
        disabled={!handleLongPress && !isImage && !isFile}
      >
        {isDeleted ? (
          <View style={styles.deletedBubble}>
            <Icon name="slash" size={13} color={Colors.textMuted} />
            <Text style={styles.deletedText}>
              {isOwn ? 'You deleted this message' : DELETED_MESSAGE_TEXT}
            </Text>
          </View>
        ) : emojiOnly ? (
          <Text style={styles.emojiOnly}>{text}</Text>
        ) : isImage ? (
          <Image source={{ uri: fileUrl }} style={styles.imagePreview} resizeMode="cover" />
        ) : (
          <View
            style={[
              styles.bubble,
              isOwn ? styles.bubbleOwn : styles.bubbleOther,
              isCurrentMatch && styles.bubbleMatch,
            ]}
          >
            {isFile && (
              <View style={styles.fileContainer}>
                <Icon name="paperclip" size={16} color={isOwn ? Colors.white : Colors.accent} />
                <Text style={[styles.fileName, isOwn && styles.fileNameOwn]} numberOfLines={1}>
                  {message.fileName || 'File'}
                </Text>
                <Icon name="download" size={14} color={isOwn ? Colors.white : Colors.textMuted} />
              </View>
            )}
            {showText && (
              <HighlightedText
                text={text}
                term={searchTerm}
                style={[styles.text, isOwn ? styles.textOwn : styles.textOther]}
              />
            )}
          </View>
        )}
      </TouchableOpacity>

      {meta}

      {/* Plain-background messages (image / emoji) keep the same spacing as bubbles. */}
      {plainBackground && <View style={styles.plainSpacer} />}

      {isImage && (
        <Modal
          visible={previewVisible}
          transparent
          animationType="fade"
          onRequestClose={() => setPreviewVisible(false)}
        >
          <View style={styles.modalContainer}>
            <Image source={{ uri: fileUrl }} style={styles.modalImage} resizeMode="contain" />
            <TouchableOpacity
              style={[styles.modalBtn, styles.modalDownloadBtn, { top: insets.top + 12 }]}
              onPress={openFile}
              accessibilityRole="button"
              accessibilityLabel="Download">
              <Icon name="download" size={22} color={Colors.white} />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.modalBtn, { top: insets.top + 12 }]}
              onPress={() => setPreviewVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Close">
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
  senderName: {
    fontFamily: Fonts.family,
    fontSize: 11,
    color: Colors.textMuted,
    marginBottom: 2,
    paddingHorizontal: 2,
  },
  textRight: {
    textAlign: 'right',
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
  bubbleMatch: {
    borderWidth: 2,
    borderColor: Colors.accent,
  },
  highlight: {
    backgroundColor: '#FFD8C7',
    color: '#000000',
  },
  deletedBubble: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: BorderRadius.lg,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: Colors.gray300,
    backgroundColor: Colors.primaryLight,
  },
  deletedText: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    fontStyle: 'italic',
    color: Colors.gray500,
  },
  emojiOnly: {
    fontFamily: Fonts.family,
    fontSize: 36,
    lineHeight: 44,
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
  // Below the bubble, so it stays readable on any bubble colour.
  meta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
    paddingHorizontal: 2,
  },
  metaRight: {
    justifyContent: 'flex-end',
  },
  metaLeft: {
    justifyContent: 'flex-start',
  },
  pinIcon: {
    marginRight: 1,
  },
  edited: {
    fontFamily: Fonts.family,
    fontSize: 10,
    fontStyle: 'italic',
    color: Colors.textMuted,
  },
  time: {
    fontFamily: Fonts.family,
    fontSize: 10,
    color: Colors.textMuted,
  },
  sending: {
    fontFamily: Fonts.family,
    fontSize: 10,
    fontStyle: 'italic',
    color: Colors.textMuted,
  },
  failed: {
    fontFamily: Fonts.family,
    fontSize: 10,
    fontWeight: '600',
    color: Colors.error,
  },
  tick: {
    fontSize: 10,
    color: Colors.textMuted,
  },
  tickSeen: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.accentNavy,
  },
  plainSpacer: {
    height: 2,
  },
  imagePreview: {
    width: 200,
    height: 150,
    borderRadius: BorderRadius.md,
    borderWidth: 1,
    borderColor: Colors.gray200,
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
    flexShrink: 1,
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
    borderRadius: BorderRadius.lg,
    paddingHorizontal: 14,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    maxWidth: '90%',
    borderWidth: 1,
    borderColor: '#C7D2FE',
  },
  systemIcon: {
    marginRight: 6,
  },
  systemText: {
    fontFamily: Fonts.family,
    fontSize: Typography.xs,
    color: '#3730A3',
    flexShrink: 1,
    lineHeight: 16,
  },
  // Modal Preview Styles
  modalContainer: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.95)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalBtn: {
    position: 'absolute',
    right: 16,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 10,
  },
  modalDownloadBtn: {
    right: 72,
  },
  modalImage: {
    width: '100%',
    height: '80%',
  },
});
