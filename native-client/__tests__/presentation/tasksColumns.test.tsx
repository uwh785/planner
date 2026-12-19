import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react-native';
import type { TaskCardModel } from '@/presentation/components/molecules/TaskCard';
import { TasksView } from '@/presentation/components/organisms/TasksView';
import { withLocale } from '../helpers/i18n';

const task = (id: string): TaskCardModel => ({
  id,
  title: `Task ${id}`,
  description: '',
  priority: 0,
  status: 'pending',
  due: null,
  timer: null,
});

describe('TasksView on a desktop window', () => {
  it('lays four tasks out three to a row, all of them reachable', async () => {
    const { Wrapper, ready } = withLocale('en');
    await ready;
    const onOpenTask = jest.fn();
    render(
      <Wrapper>
        <TasksView
          header={null}
          open={['1', '2', '3', '4'].map(task)}
          completed={[]}
          completedTotal={0}
          completedMode="none"
          filtered={false}
          completing={new Set()}
          completedExpanded={false}
          onToggleCompleted={jest.fn()}
          onStartTask={jest.fn()}
          onPauseTask={jest.fn()}
          onCompleteTask={jest.fn()}
          onUndo={jest.fn()}
          onOpenTask={onOpenTask}
          columns={3}
        />
      </Wrapper>,
    );
    for (const id of ['1', '2', '3', '4']) {
      expect(screen.getByText(`Task ${id}`)).toBeTruthy();
    }
    fireEvent.press(screen.getByText('Task 4'));
    expect(onOpenTask).toHaveBeenCalledWith('4');
  });
});
