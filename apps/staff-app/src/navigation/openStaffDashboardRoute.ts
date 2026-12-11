import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { StaffDashboardSimpleRoute, StaffDashboardStackParamList } from './DashboardStack';

type DashboardNavigation = NativeStackNavigationProp<
  StaffDashboardStackParamList,
  StaffDashboardSimpleRoute
>;

/**
 * Opens a dashboard screen that takes no params.
 * React Navigation's `navigate` overload does not accept a union of screen names,
 * so the call is narrowed to routes whose params are `undefined`.
 */
export function openStaffDashboardRoute(
  navigation: DashboardNavigation,
  route: StaffDashboardSimpleRoute
): void {
  (navigation.navigate as (screen: StaffDashboardSimpleRoute) => void)(route);
}
