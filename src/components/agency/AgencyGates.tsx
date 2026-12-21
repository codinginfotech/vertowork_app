/**
 * Agency-mode notice shown in place of a freelancer feature: applying without
 * "Send proposals" (the server refuses it too).
 */
import React from 'react';
import { Modal, Text, View } from 'react-native';
import { Colors, Spacing } from '../../theme';
import { agencyStyles as s, Btn } from './TeamUi';

export function NoProposalPermissionModal({ visible, agencyName, onClose }: { visible: boolean; agencyName: string; onClose: () => void }) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: Colors.overlay, justifyContent: 'center', padding: Spacing.lg }}>
        <View style={[s.card, { padding: Spacing.lg }]}>
          <Text style={s.strong}>You can't apply for {agencyName}</Text>
          <Text style={[s.body, { marginTop: 6 }]}>
            You don't have permission to send proposals for this agency. Ask the owner or an admin.
          </Text>
          <Btn label="OK" onPress={onClose} style={{ marginTop: Spacing.md, alignSelf: 'flex-end' }} />
        </View>
      </View>
    </Modal>
  );
}
