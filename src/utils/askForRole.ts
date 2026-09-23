import {Alert} from 'react-native';
import type {SignupRole} from '../services/firebaseAuth';

/**
 * First Google sign-in with no account yet: ask how they'll use VertoWork
 * (the website shows the same choice as its "Login as" modal).
 */
export function askForRole(): Promise<SignupRole | null> {
  return new Promise(resolve => {
    Alert.alert(
      'One last step',
      'How do you want to use VertoWork?',
      [
        {text: "I'm a Freelancer", onPress: () => resolve('freelancer')},
        {text: "I'm Hiring", onPress: () => resolve('client')},
        {text: 'Cancel', style: 'cancel', onPress: () => resolve(null)},
      ],
      {cancelable: true, onDismiss: () => resolve(null)},
    );
  });
}
