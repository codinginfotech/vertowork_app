/**
 * AttachmentPicker — uses react-native-image-picker (already installed)
 * Supports picking images, videos, and generic files from the device
 */
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Modal,
  Alert,
} from 'react-native';
import {
  launchImageLibrary,
  launchCamera,
  type ImagePickerResponse,
  type Asset,
} from 'react-native-image-picker';
import { pick, types, isErrorWithCode, errorCodes } from '@react-native-documents/picker';
import Icon from 'react-native-vector-icons/Feather';
import { Fonts, Colors, Typography, Spacing, BorderRadius } from '../../theme';

interface AttachmentResult {
  uri: string;
  name: string;
  type: string;
  size?: number;
}

interface Props {
  visible: boolean;
  onClose: () => void;
  onPick: (file: AttachmentResult) => void;
}

/** Tell the user why nothing happened (no permission, no camera, …) instead of failing silently. */
function reportPickerError(response: ImagePickerResponse) {
  const message =
    response.errorCode === 'permission'
      ? 'Permission denied. Please allow access in your device settings and try again.'
      : response.errorCode === 'camera_unavailable'
      ? 'No camera is available on this device.'
      : response.errorMessage || 'Something went wrong. Please try again.';
  Alert.alert("Couldn't add attachment", message);
}

export default function AttachmentPicker({ visible, onClose, onPick }: Props) {
  const handleImageLibrary = () => {
    onClose();
    launchImageLibrary(
      { mediaType: 'mixed', quality: 0.8, selectionLimit: 1 },
      (response: ImagePickerResponse) => {
        if (response.didCancel) return;
        if (response.errorCode) return reportPickerError(response);
        const asset: Asset | undefined = response.assets?.[0];
        if (!asset?.uri) return;
        onPick({
          uri: asset.uri,
          name: asset.fileName || `file_${Date.now()}`,
          type: asset.type || 'image/jpeg',
          size: asset.fileSize,
        });
      },
    );
  };

  const handleCamera = () => {
    onClose();
    launchCamera(
      { mediaType: 'photo', quality: 0.8 },
      (response: ImagePickerResponse) => {
        if (response.didCancel) return;
        if (response.errorCode) return reportPickerError(response);
        const asset: Asset | undefined = response.assets?.[0];
        if (!asset?.uri) return;
        onPick({
          uri: asset.uri,
          name: asset.fileName || `photo_${Date.now()}.jpg`,
          type: asset.type || 'image/jpeg',
          size: asset.fileSize,
        });
      },
    );
  };

  const handleDocument = async () => {
    onClose();
    try {
      const [response] = await pick({
        type: [types.allFiles],
      });
      onPick({
        uri: response.uri,
        name: response.name || `file_${Date.now()}`,
        type: response.type || 'application/octet-stream',
        size: response.size || undefined,
      });
    } catch (err) {
      if (isErrorWithCode(err) && err.code === errorCodes.OPERATION_CANCELED) {
        // User cancelled
      } else {
        Alert.alert('Error', 'Failed to pick document');
      }
    }
  };

  const options = [
    { icon: 'image', label: 'Photo Library', onPress: handleImageLibrary, color: Colors.accentNavy },
    { icon: 'camera', label: 'Take Photo', onPress: handleCamera, color: Colors.accent },
    { icon: 'file-text', label: 'Document', onPress: handleDocument, color: '#10b981' },
    { icon: 'x', label: 'Cancel', onPress: onClose, color: Colors.textMuted },
  ];

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <TouchableOpacity style={styles.backdrop} onPress={onClose} activeOpacity={1}>
        <View style={styles.sheet}>
          <View style={styles.handleBar} />
          <Text style={styles.title}>Add Attachment</Text>
          {options.map(opt => (
            <TouchableOpacity
              key={opt.label}
              style={styles.option}
              onPress={opt.onPress}
            >
              <View style={[styles.iconWrap, { backgroundColor: opt.color + '18' }]}>
                <Icon name={opt.icon} size={20} color={opt.color} />
              </View>
              <Text style={[styles.optionText, { color: opt.color }]}>{opt.label}</Text>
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
    backgroundColor: 'rgba(0,0,0,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: Colors.white,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: Spacing.base,
    paddingBottom: 36,
    paddingTop: 12,
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: Colors.gray300,
    alignSelf: 'center',
    marginBottom: 16,
  },
  title: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.bold,
    color: Colors.text,
    marginBottom: 12,
    textAlign: 'center',
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.gray100,
  },
  iconWrap: {
    width: 42,
    height: 42,
    borderRadius: 21,
    justifyContent: 'center',
    alignItems: 'center',
  },
  optionText: {
    fontFamily: Fonts.family,
    fontSize: Typography.base,
    fontWeight: Typography.medium,
  },
});
