/**
 * Agency-mode notices shown in place of a freelancer feature:
 * - applying without "Send proposals" (the server refuses it too);
 * - buying plans or bids for the agency, which happens on the website.
 */
import React from 'react';
import { Linking, Modal, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Icon from 'react-native-vector-icons/Feather';
import { useNavigation } from '@react-navigation/native';
import { Colors, Spacing } from '../../theme';
import { WEB_BASE_URL } from '../../config/env';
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

/** Agency plans and bids: bought on the website (decision for the app). */
export function AgencyPurchaseOnWebsite({ title, path }: { title: string; path: string }) {
  const navigation = useNavigation<any>();
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: Colors.primaryLight }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: Spacing.base, gap: 12 }}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Icon name="arrow-left" size={22} color={Colors.text} />
        </TouchableOpacity>
        <Text style={s.strong}>{title}</Text>
      </View>
      <View style={{ padding: Spacing.xl, alignItems: 'center', gap: Spacing.md }}>
        <Icon name="globe" size={34} color={Colors.accentNavy} />
        <Text style={[s.body, { textAlign: 'center' }]}>
          Agency plans and agency bids are managed on the VertoWork website. Sign in there, switch to your agency and open
          {path === '/freelancer-plans' ? ' Plans' : ' Buy Bids'}.
        </Text>
        <Btn label="Open the website" onPress={() => Linking.openURL(`${WEB_BASE_URL}${path}`).catch(() => {})} />
      </View>
    </SafeAreaView>
  );
}
