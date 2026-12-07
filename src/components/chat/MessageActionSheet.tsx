/**
 * MessageActionSheet — bottom sheet opened by long-pressing a message.
 * The website shows these as hover buttons; phones have no hover.
 */
import React from 'react';
import { Modal, View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing } from '../../theme';

export interface MessageAction {
  key: string;
  label: string;
  icon: string;
  danger?: boolean;
  onPress: () => void;
}

interface Props {
  visible: boolean;
  preview?: string;
  actions: MessageAction[];
  onClose: () => void;
}

export default function MessageActionSheet({ visible, preview, actions, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} activeOpacity={1} onPress={onClose}>
        <View style={styles.sheet}>
          <View style={styles.handle} />
          {!!preview && (
            <Text style={styles.preview} numberOfLines={2}>
              {preview}
            </Text>
          )}
          {actions.map(action => (
            <TouchableOpacity
              key={action.key}
              style={styles.row}
              onPress={() => {
                onClose();
                action.onPress();
              }}
            >
              <Icon
                name={action.icon}
                size={18}
                color={action.danger ? Colors.error : Colors.accentNavy}
              />
              <Text style={[styles.label, action.danger && styles.labelDanger]}>{action.label}</Text>
            </TouchableOpacity>
          ))}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.white,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    paddingHorizontal: Spacing.base,
    paddingTop: 10,
    paddingBottom: 32,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.gray300,
    alignSelf: 'center',
    marginBottom: 12,
  },
  preview: {
    fontFamily: Fonts.family,
    fontSize: Typography.sm,
    color: Colors.textSecondary,
    paddingBottom: 10,
    marginBottom: 4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 48,
  },
  label: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    color: Colors.text,
  },
  labelDanger: {
    color: Colors.error,
  },
});
