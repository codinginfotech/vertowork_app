import React from 'react';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import Icon from 'react-native-vector-icons/Feather';
import {View, Text, StyleSheet} from 'react-native';
import {Fonts, Colors} from '../theme';

// Screens
import ClientOverviewScreen from '../screens/client/ClientOverviewScreen';
import ClientCurrentJobsScreen from '../screens/client/ClientCurrentJobsScreen';
import ClientCompletedJobsScreen from '../screens/client/ClientCompletedJobsScreen';
import ClientSavedFreelancersScreen from '../screens/client/ClientSavedFreelancersScreen';
import ClientDraftJobsScreen from '../screens/client/ClientDraftJobsScreen';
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

export default function ClientNavigator() {
  return (
    <Tab.Navigator
      screenOptions={({route}) => ({
        headerShown: false,
        tabBarActiveTintColor: Colors.accent,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarLabelStyle: {fontFamily: Fonts.family, fontSize: 10},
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
          let iconName = 'home';
          if (route.name === 'Overview') iconName = 'grid';
          else if (route.name === 'Current') iconName = 'briefcase';
          else if (route.name === 'Completed') iconName = 'check-circle';
          else if (route.name === 'Saved') iconName = 'bookmark';
          else if (route.name === 'Drafts') iconName = 'file-text';
          else if (route.name === 'Messages') {
            return <MessageTabIcon color={color} size={size - 2} />;
          }
          return <Icon name={iconName} size={size - 2} color={color} />;
        },
      })}>
      <Tab.Screen name="Overview" component={ClientOverviewScreen} />
      <Tab.Screen name="Current" component={ClientCurrentJobsScreen} />
      <Tab.Screen name="Completed" component={ClientCompletedJobsScreen} />
      <Tab.Screen name="Saved" component={ClientSavedFreelancersScreen} />
      <Tab.Screen name="Drafts" component={ClientDraftJobsScreen} />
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
