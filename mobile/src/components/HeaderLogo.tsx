import { Image } from 'react-native';
/** Small bobble-hat carp in the black header (brand). Decorative. */
export function HeaderLogo() { return <Image source={require('../../assets/brand/carp-happy.png')} accessible={false} style={{ width: 34, height: 34, borderRadius: 17, marginRight: 12, borderWidth: 1.5, borderColor: '#f2b632' }} />; }
