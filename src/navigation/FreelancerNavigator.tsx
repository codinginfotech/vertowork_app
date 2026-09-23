import React from 'react';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import Icon from 'react-native-vector-icons/Feather';
import {View, Text, StyleSheet} from 'react-native';
import {Fonts, Colors} from '../theme';

// Screens
import FreelancerOverviewScreen from '../screens/freelancer/FreelancerOverviewScreen';
import FreelancerCurrentJobsScreen from '../screens/freelancer/FreelancerCurrentJobsScreen';
import FreelancerCompletedJobsScreen from '../screens/freelancer/FreelancerCompletedJobsScreen';
import FreelancerBidInsightsScreen from '../screens/freelancer/FreelancerBidInsightsScreen';
import MessagesScreen from '../screens/chat/MessagesScreen';
import {useChatStore} from '../store/chatStore';

const Tab = createBottomTabNavigator();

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
      <Tab.Screen name="Overview" component={FreelancerOverviewScreen} />
      <Tab.Screen name="Current" component={FreelancerCurrentJobsScreen} />
      <Tab.Screen name="Completed" component={FreelancerCompletedJobsScreen} />
      <Tab.Screen name="Bids" component={FreelancerBidInsightsScreen} />
      <Tab.Screen name="Messages" component={MessagesScreen} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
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
