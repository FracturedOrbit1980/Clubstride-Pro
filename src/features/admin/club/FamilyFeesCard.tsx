import React, { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { ci } from '../../shared/ci';
import { demoClubOffice } from './demoOffice';
import { formatZar, memberBalance, type ClubOffice } from './office';

export const FamilyFeesCard: React.FC<{ squadPlayerIds: readonly string[] }> = ({ squadPlayerIds }) => {
  const [office, setOffice] = useState<ClubOffice | null>(null);
  useEffect(() => {
    void AsyncStorage.getItem('cs.club.office.v1').then(raw => {
      if (!raw) { setOffice(demoClubOffice()); return; }
      try { setOffice(JSON.parse(raw) as ClubOffice); } catch { setOffice(demoClubOffice()); }
    });
  }, []);
  if (!office) return null;
  const members = office.members.filter(member => member.squadPlayerId && squadPlayerIds.includes(member.squadPlayerId));
  if (members.length === 0) return null;
  return (
    <View style={styles.card}>
      <Text style={styles.title}>Payment status</Text>
      {members.map(member => {
        const balance = memberBalance(member.id, office.ledger);
        return <Text key={member.id} style={styles.meta}>{member.name}: {balance.outstanding > 0 ? `${formatZar(balance.outstanding)} outstanding` : 'Paid up'}</Text>;
      })}
    </View>
  );
};

const styles = {
  card: { padding: 14, borderRadius: ci.radius.card, backgroundColor: ci.color.surface, gap: 6 },
  title: { color: ci.color.text, fontSize: 16, fontWeight: '800' as const },
  meta: { color: ci.color.muted, fontSize: 13, lineHeight: 19 },
};
