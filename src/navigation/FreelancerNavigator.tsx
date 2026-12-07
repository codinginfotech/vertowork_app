import React from 'react';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import Icon from 'react-native-vector-icons/Feather';
import {View, Text, StyleSheet, ActivityIndicator} from 'react-native';
import {Fonts, Colors} from '../theme';

// Screens
import FreelancerOverviewScreen from '../screens/freelancer/FreelancerOverviewScreen';
import FreelancerCurrentJobsScreen from '../screens/freelancer/FreelancerCurrentJobsScreen';
import FreelancerCompletedJobsScreen from '../screens/freelancer/FreelancerCompletedJobsScreen';
import FreelancerBidInsightsScreen from '../screens/freelancer/FreelancerBidInsightsScreen';
import MessagesScreen from '../screens/chat/MessagesScreen';
import {useChatStore} from '../store/chatStore';
import AgencyDashboardScreen from '../screens/account/AgencyDashboardScreen';
import {useActiveAgency, useAgencyMode} from '../hooks/useAccount';
import {SafeAreaView} from 'react-native-safe-area-context';
import ScreenHeader from '../components/common/ScreenHeader';

const Tab = createBottomTabNavigator();

/** Agency mode opens the agency's dashboard (website: /agency-dashboard). */
function OverviewTab() {
  return useAgencyMode() ? <AgencyDashboardScreen /> : <FreelancerOverviewScreen />;
}

/** In agency mode the job lists are the agency's: "See jobs & contracts" needed. */
function withJobsPermission(Screen: React.ComponentType<any>, title: string) {
  return function JobsTab(props: any) {
    const {active, agency, isLoading} = useActiveAgency();
    // Same header as the tab screen itself: the back arrow returns to Overview.
    const header = (
      <ScreenHeader
        title={title}
        applyTopInset={false}
        onBack={() => props.navigation?.navigate('FreelancerHome', {screen: 'Overview'})}
      />
    );
    if (active && isLoading) {
      return (
        <SafeAreaView style={styles.screen} edges={['top']}>
          {header}
          <View style={styles.noAccess}>
            <ActivityIndicator color={Colors.accent} />
          </View>
        </SafeAreaView>
      );
    }
    if (active && !agency?.myPermissions.view_jobs) {
      return (
        <SafeAreaView style={styles.screen} edges={['top']}>
          {header}
          <View style={styles.noAccess}>
            <Icon name="lock" size={28} color={Colors.accentNavy} />
            <Text style={styles.noAccessTitle}>No access</Text>
            <Text style={styles.noAccessText}>
              You don't have permission to see the agency's jobs. Ask the agency owner or an admin.
            </Text>
          </View>
        </SafeAreaView>
      );
    }
    return <Screen {...props} />;
  };
}
const CurrentTab = withJobsPermission(FreelancerCurrentJobsScreen, 'Current Jobs');
const CompletedTab = withJobsPermission(FreelancerCompletedJobsScreen, 'Completed Jobs');

function MessageTabIcon({color, size}: {color: string; size: number}) {
  const {totalUnread} = useChatStore();
  return (
    <View>
      <Icon name="message-square" size={size} color={color} />
      {totalUnread > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{totalUnread > 99 ? '99+' : totalUnread}</Text>
        </View>
      )}
    </View>
  );
}

export default function FreelancerNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({route}) => ({
        headerShown: false,
        tabBarActiveTintColor: Colors.accent,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarStyle: {
          backgroundColor: Colors.white,
          borderTopWidth: 1,
          borderTopColor: Colors.gray200,
          elevation: 8,
          shadowColor: '#000',
          shadowOffset: {width: 0, height: -2},
          shadowOpacity: 0.1,
          shadowRadius: 4,
        },
        tabBarIcon: ({color, size}) => {
          if (route.name === 'Overview') return <Icon name="grid" size={size} color={color} />;
          if (route.name === 'Current') return <Icon name="briefcase" size={size} color={color} />;
          if (route.name === 'Completed') return <Icon name="check-circle" size={size} color={color} />;
          if (route.name === 'Bids') return <Icon name="bar-chart-2" size={size} color={color} />;
          if (route.name === 'Messages') return <MessageTabIcon color={color} size={size} />;
          return <Icon name="home" size={size} color={color} />;
        },
      })}>
      <Tab.Screen name="Overview" component={OverviewTab} />
      <Tab.Screen name="Current" component={CurrentTab} />
      <Tab.Screen name="Completed" component={CompletedTab} />
      <Tab.Screen name="Bids" component={FreelancerBidInsightsScreen} />
      <Tab.Screen name="Messages" component={MessagesScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  screen: {flex: 1, backgroundColor: Colors.primaryLight},
  noAccess: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8, width: '100%', maxWidth: 720, alignSelf: 'center'},
  noAccessTitle: {fontFamily: Fonts.family, fontSize: 17, fontWeight: '700', color: Colors.text},
  noAccessText: {fontFamily: Fonts.family, fontSize: 13, color: Colors.textSecondary, textAlign: 'center'},
  badge: {
    position: 'absolute',
    top: -4,
    right: -8,
    backgroundColor: Colors.accent,
    borderRadius: 8,
    minWidth: 16,
    height: 16,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 3,
  },
  badgeText: {
    color: Colors.white,
    fontFamily: Fonts.family,
    fontSize: 9,
    fontWeight: '700',
  },
});
