import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ScheduleView } from '../../src/presentation/components/organisms/ScheduleView';
import type { WeekClass } from '../../src/presentation/components/organisms/WeekGrid';
import { withLocale } from '../helpers/i18n';

const card = (id: string, subject: string): WeekClass => ({
  startMinute: 480,
  endMinute: 540,
  id,
  subject,
  time: '08:00 – 09:00',
  place: '',
  color: '#0a84ff',
});

async function show(onChangeDay = jest.fn(), onOpenClass = jest.fn()) {
  const { Wrapper, ready } = withLocale('en');
  await ready;
  render(
    <Wrapper>
      <ScheduleView
        header={null}
        day={4}
        onChangeDay={onChangeDay}
        classes={[]}
        onOpenClass={onOpenClass}
        week={
          new Map([
            [1, [card('a', 'Física')]],
            [4, [card('b', 'Química'), card('c', 'Deep Learning')]],
          ])
        }
      />
    </Wrapper>,
  );
}

describe('ScheduleView week grid', () => {
  it('shows every day Monday first with hours down the side and its classes', async () => {
    await show();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
    const heads = [
      'Monday',
      'Tuesday',
      'Wednesday',
      'Thursday',
      'Friday',
      'Saturday',
      'Sunday',
    ];
    for (const name of heads) expect(screen.getByText(name)).toBeTruthy();
    expect(screen.getByText('Física')).toBeTruthy();
    expect(screen.getByText('Química')).toBeTruthy();
    expect(screen.getByText('Deep Learning')).toBeTruthy();
    expect(screen.getByText('08:00')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Thursday' }).props.accessibilityState
        .selected,
    ).toBe(true);
  });

  it('picks a day from its heading and opens a class from its card', async () => {
    const onChangeDay = jest.fn();
    const onOpenClass = jest.fn();
    await show(onChangeDay, onOpenClass);
    fireEvent.press(screen.getByRole('button', { name: 'Sunday' }));
    expect(onChangeDay).toHaveBeenCalledWith(0);
    fireEvent.press(screen.getByText('Física'));
    expect(onOpenClass).toHaveBeenCalledWith('a');
  });
});
